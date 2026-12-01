# C4 C3 - hotel-event-stack

## Responsabilidad

Despliega Kafka KRaft, un proceso Node.js con consumers KafkaJS y una UI Kafka opcional en la misma EC2 de BFF y Rooms. Los consumers usan grupos separados e invocan Lambdas mediante el AWS SDK y el instance profile.

<!-- mermaid-checked: no \n, no em-dash/en-dash, no {} in labels, subgraphs are id["label"], arrows are -->|"label"|, all subgraphs closed by end, ids unique -->
```mermaid
flowchart LR
    Bff["cloud-hotel-bff producer"]
    subgraph cStack["Docker Compose en EC2"]
        Broker["Kafka KRaft hotel-events"]
        subgraph cNode["Proceso Node.js event-consumer"]
            AuditConsumer["Grupo hotel-audit"]
            ChargeConsumer["Grupo payment-charge"]
            ConfirmConsumer["Grupo payment-confirm"]
            KpiConsumer["Grupo hotel-kpi-analytics"]
            Health["Health servers loopback"]
        end
        KafkaUi["Kafka UI perfil diagnostico"]
    end
    AuditLambda["Lambda audit-trail-logger"]
    ChargeLambda["Lambda payment-charge"]
    ConfirmLambda["Lambda payment-confirm"]
    KpiLambda["Lambda metric-aggregator"]

    Bff -->|"Eventos JSON"| Broker
    Broker --> AuditConsumer
    Broker --> ChargeConsumer
    Broker --> ConfirmConsumer
    Broker --> KpiConsumer
    AuditConsumer -->|"Invoke AWS SDK"| AuditLambda
    ChargeConsumer -->|"Invoke AWS SDK"| ChargeLambda
    ChargeConsumer -->|"Publica evento intermedio"| Broker
    ConfirmConsumer -->|"Invoke AWS SDK"| ConfirmLambda
    ConfirmConsumer -->|"Publica pago confirmado"| Broker
    KpiConsumer -->|"Invoke AWS SDK"| KpiLambda
    Health -.-> AuditConsumer
    Health -.-> ChargeConsumer
    Health -.-> ConfirmConsumer
    Health -.-> KpiConsumer
    KafkaUi -.->|"Solo diagnostico"| Broker
```

## Componentes

| Componente | Tipo | Responsabilidad |
|---|---|---|
| Kafka KRaft | Broker | Mantiene tópico `hotel-events` y offsets de consumer groups. |
| `event-consumer` | Proceso Node.js | Ejecuta cuatro consumers con filtros y grupos de offsets independientes. |
| `hotel-audit` | Consumer group | Entrega eventos a Lambda de auditoría. |
| `payment-charge` | Consumer group | Procesa `payment.requested` y publica `payment.charge.completed` si la Lambda responde correctamente. |
| `payment-confirm` | Consumer group | Procesa evento intermedio, invoca confirmación y publica `payment.confirmed`. |
| `hotel-kpi-analytics` | Consumer group | Selecciona eventos relevantes para el agregador KPI. |
| Health servers | Operación | Exponen estado local en puertos 8081, 8082, 8083 y 8085. |
| Kafka UI | Diagnóstico opcional | Se inicia con perfil `diagnostics` y escucha en loopback. |
| GitHub Actions | CI/CD | Pruebas, validación de Compose, empaquetado y despliegue SSH a EC2. |

## Propiedades operativas

- Los offsets se confirman después de la respuesta exitosa de Lambda; el error permite reintento.
- Kafka y endpoints de salud/UI se deben mantener en loopback y no abrirse en el Security Group.
- Los consumers usan el instance profile EC2, no claves AWS escritas en el archivo Compose.
- La UI es opcional, no forma parte del flujo del usuario final.
