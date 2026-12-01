# C4 C3 - Repositorio cloud-hotel-lambda

## Responsabilidad

Repositorio Node.js que agrupa funciones Lambda para procesar reservas, cambios de estado, pagos, auditoría y KPI. Las funciones se activan desde SQS o desde los consumers Kafka/servicios internos y acceden a AWS/Supabase con roles de ejecución.

<!-- mermaid-checked: no \n, no em-dash/en-dash, no {} in labels, subgraphs are id["label"], arrows are -->|"label"|, all subgraphs closed by end, ids unique -->
```mermaid
flowchart LR
    SqsCreate["SQS reservation queue"]
    SqsStatus["SQS status queue"]
    Consumer["Node.js Kafka consumers"]
    subgraph cReservation["Reserva y estado"]
        cRecorderHandler["reservation-recorder handler"]
        cRecorderService["Recorder service"]
        cStatusHandler["status updater EmailJS handler"]
        cStatusService["Status updater service"]
        cPgRepo["PostgreSQL repositories"]
        cRecorderNotice["Notifier SES del recorder"]
        cStatusNotice["Notifier EmailJS del updater"]
    end
    subgraph cEventFunctions["Eventos Kafka"]
        cCharge["payment-charge"]
        cConfirm["payment-confirm"]
        cAudit["audit-trail-logger"]
        cMetrics["metric-aggregator"]
    end
    cSql[("Supabase PostgreSQL")]
    cAuditTable[("DynamoDB audit table")]
    cKpiTable[("DynamoDB KPI table")]
    cSes["Amazon SES"]
    cEmailJs["EmailJS"]

    SqsCreate --> cRecorderHandler
    SqsStatus --> cStatusHandler
    cRecorderHandler --> cRecorderService
    cStatusHandler --> cStatusService
    cRecorderService --> cPgRepo
    cStatusService --> cPgRepo
    cPgRepo --> cSql
    cRecorderService -.-> cRecorderNotice
    cStatusService -.-> cStatusNotice
    cRecorderNotice -.-> cSes
    cStatusNotice -.-> cEmailJs
    Consumer --> cCharge
    Consumer --> cConfirm
    Consumer --> cAudit
    Consumer --> cMetrics
    cCharge -->|"Transaccion SQL"| cSql
    cConfirm -->|"Actualiza estado"| cSql
    cAudit -->|"PutItem idempotente"| cAuditTable
    cMetrics -->|"Metricas y actividad"| cKpiTable
    cRecorderService -->|"Confirmacion KPI"| cMetrics
    cStatusService -->|"Confirmacion KPI"| cMetrics
```

## Inventario funcional

| Función | Entrada | Persistencia/efecto | Estado conocido |
|---|---|---|---|
| `reservation-recorder` | SQS desde SNS | Guarda una reserva y actualiza la disponibilidad en Supabase; intenta enviar un correo con SES y avisa al agregador KPI. | Parte del flujo activo. |
| `reservation-status-updater-emailjs` | SQS desde SNS | Actualiza el estado de la reserva y la disponibilidad cuando corresponde; intenta enviar el correo con EmailJS. | La base y la web se actualizaron en la última prueba; el correo no llegó. |
| `payment-charge` | Evento Kafka procesado por un consumer | Guarda la primera etapa del pago simulado en Supabase. | No realiza un cobro real. |
| `payment-confirm` | Evento Kafka procesado por un consumer | Cambia el pago a `CONFIRMED` en Supabase. | Se observó actividad de pago confirmado en el panel. |
| `audit-trail-logger` | Eventos Kafka procesados por un consumer | Guarda eventos de auditoría en DynamoDB y evita duplicados. | Código activo; la escritura se debe comprobar en la tabla de AWS. |
| `metric-aggregator` | Consumers Kafka y Lambdas de reserva | Actualiza los contadores y la actividad del panel en DynamoDB. | El panel KPI cargó datos en producción. |

## Estructura común por función

- El **handler** recibe el mensaje y comprueba que tenga el formato esperado.
- El **service** aplica las reglas de la operación.
- Los conectores guardan datos en Supabase o DynamoDB y llaman al servicio de correo configurado.
- Las pruebas locales revisan las funciones sin conectarse a los datos reales.
- GitHub Actions prueba, empaqueta y actualiza funciones existentes. Algunos recursos de AWS se crean o configuran aparte.

## Nota de mensajería

SNS separa los mensajes por tipo y los envía a colas SQS. El sistema usa la Lambda `reservation-status-updater-emailjs` para cambios de estado; las funciones anteriores `reservation-query` y `reservation-status-updater` no forman parte del flujo activo documentado.

Si más de una Lambda usa la misma cola, SQS reparte los mensajes entre ellas; no manda una copia a cada función. Para duplicar la entrega, cada función necesita su propia cola conectada a SNS.
