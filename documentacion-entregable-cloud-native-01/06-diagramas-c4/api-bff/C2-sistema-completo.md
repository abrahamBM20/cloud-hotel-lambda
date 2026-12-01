# C4 C2 - Contenedores del sistema Hotel Boutique 360

Este es el único C2 del paquete. Muestra los contenedores desplegables y sus conexiones, con proveedores. `C2` se usa aquí en el sentido de nivel de contenedores del modelo C4.

<!-- mermaid-checked: no \n, no em-dash/en-dash, no {} in labels, subgraphs are id["label"], arrows are -->|"label"|, all subgraphs closed by end, ids unique -->
```mermaid
flowchart LR
    Guest["Huesped"]
    Staff["Recepcionista"]
    Admin["Administrador"]
    Cognito["Amazon Cognito"]
    subgraph Vercel["Vercel"]
        Frontend["React frontend"]
    end
    subgraph AWS["Amazon Web Services us-east-1"]
        Gateway["API Gateway"]
        subgraph EC2["EC2 hotel"]
            BFF["Spring Boot BFF"]
            Rooms["Spring Boot ms-hotel-rooms"]
            Kafka["Kafka KRaft"]
            Consumers["Node.js consumers"]
            KafkaUI["Kafka UI opcional"]
        end
        SNS["SNS reservation topic"]
        SQSCreate["SQS reservation queue"]
        SQSStatus["SQS status queue"]
        Recorder["Lambda reservation-recorder"]
        StatusLambda["Lambda status updater EmailJS"]
        ChargeLambda["Lambda payment-charge"]
        ConfirmLambda["Lambda payment-confirm"]
        AuditLambda["Lambda audit-trail-logger"]
        MetricLambda["Lambda metric-aggregator"]
        AuditDB[("DynamoDB hotel-event-audit")]
        KpiDB[("DynamoDB hotel-kpi-dashboard")]
        SES["Amazon SES"]
    end
    subgraph Supabase["Supabase"]
        SQL[("PostgreSQL hotel data")]
    end
    EmailJS["EmailJS opcional"]

    Guest --> Cognito
    Staff --> Cognito
    Admin --> Cognito
    Cognito -->|"OIDC token"| Frontend
    Frontend -->|"HTTPS con JWT"| Gateway
    Gateway -->|"Integracion y secreto inyectado"| BFF
    BFF -->|"Catalogo y reservas REST"| Rooms
    Rooms -->|"JPA SQL"| SQL
    BFF -->|"Solicitud y estado"| SNS
    SNS --> SQSCreate
    SNS --> SQSStatus
    SQSCreate --> Recorder
    SQSStatus --> StatusLambda
    Recorder -->|"Reserva y disponibilidad"| SQL
    StatusLambda -->|"Estado y disponibilidad"| SQL
    Recorder -->|"Confirmacion"| MetricLambda
    StatusLambda -->|"Confirmacion"| MetricLambda
    Recorder -->|"Aviso SES"| SES
    StatusLambda -.->|"Correo no recibido en ultima prueba"| EmailJS
    BFF -->|"Eventos de reserva y pago"| Kafka
    Kafka --> Consumers
    Consumers -->|"Grupo auditoria"| AuditLambda
    AuditLambda --> AuditDB
    Consumers -->|"Grupo KPI"| MetricLambda
    Consumers -->|"Grupo payment charge"| ChargeLambda
    ChargeLambda -->|"Estado simulado"| SQL
    Consumers -->|"Grupo payment confirm"| ConfirmLambda
    ConfirmLambda -->|"Confirmacion"| SQL
    Consumers -->|"Publica evento confirmado"| Kafka
    MetricLambda --> KpiDB
    BFF -->|"GetItem y Query KPI"| KpiDB
    KafkaUI -.->|"Diagnostico local opcional"| Kafka
```

## Lectura del diagrama

- Los usuarios se autentican mediante Cognito; el frontend solo llama al API Gateway.
- El BFF valida JWT y grupos. API Gateway agrega el secreto de integración antes de invocar el BFF. La validación del JWT en la API se hace en el código del BFF; no se representa un authorizer de API Gateway como hecho comprobado.
- BFF y Rooms se ejecutan en la misma EC2 según la configuración revisada; Rooms utiliza Supabase como PostgreSQL.
- SNS/SQS es el camino asíncrono de reservas y estados.
- Kafka procesa eventos de reserva/pago mediante grupos independientes. El consumer de cobro publica el evento intermedio que habilita el consumer de confirmación.
- El BFF consulta la tabla KPI de DynamoDB directamente; la ocupación la calcula con la respuesta del servicio Rooms.
- La línea discontinua hacia EmailJS señala una integración cuyo envío real no se ha verificado correctamente.

## Nota de topología SQS

Un mismo mensaje SQS es consumido por un solo consumidor competidor. Si se requiere que más de una Lambda reciba todos los cambios de estado, cada función necesita su propia cola suscrita al topic SNS. Verificar los event source mappings desplegados antes de presentar la distribución como fan-out.

## Tecnologías y responsabilidad

| Contenedor/servicio | Proveedor | Responsabilidad |
|---|---|---|
| React SPA | Vercel | Interfaz, autenticación OIDC y llamadas HTTP. |
| API Gateway | AWS | Entrada HTTPS y enrutamiento hacia EC2. |
| Cognito | AWS | Identidad, sesión y grupos de usuario. |
| BFF | AWS EC2 | Endpoints de aplicación, autorización, SNS/Kafka y lectura KPI. |
| ms-hotel-rooms | AWS EC2 | CRUD de habitaciones y lectura de reservas. |
| Kafka y consumers | AWS EC2 | Broker y procesamiento por grupos de consumidores. |
| Lambdas | AWS Lambda | Procesamiento asíncrono y serverless. |
| SQS/SNS | AWS | Enrutamiento durable de eventos de reservas. |
| Supabase PostgreSQL | Supabase | Datos operacionales SQL. |
| DynamoDB | AWS | Auditoría, métricas y actividad administrativa. |
