# C4 C3 - API BFF

## Responsabilidad

API Spring Boot en EC2. Centraliza entrada desde API Gateway, validación de JWT y secreto de integración, autorización por grupos, lógica de reservas/pagos, delegación a Rooms, publicación SNS/Kafka y lectura KPI desde DynamoDB.

<!-- mermaid-checked: no \n, no em-dash/en-dash, no {} in labels, subgraphs are id["label"], arrows are -->|"label"|, all subgraphs closed by end, ids unique -->
```mermaid
flowchart LR
    subgraph cHttp["Capa HTTP"]
        cReservationCtrl["ReservationController"]
        cRoomCtrl["RoomController"]
        cPaymentCtrl["PaymentController"]
        cDashboardCtrl["DashboardController"]
        cHealthCtrl["HealthCheckController"]
    end
    subgraph cUseCases["Servicios de aplicacion"]
        cReservationSvc["ReservationService"]
        cRoomSvc["RoomService"]
        cPaymentSvc["PaymentService"]
        cDashboardSvc["DashboardService"]
    end
    subgraph cAdapters["Clientes y acceso a datos"]
        cSnsPublisher["ReservationEventPublisher"]
        cKafkaPublisher["HotelEventPublisher"]
        cRoomsClient["RestClient de Rooms"]
        cKpiRepository["DashboardRepository"]
    end
    subgraph cSecurity["Seguridad transversal"]
        cSecurityConfig["SecurityConfig"]
        cGatewayFilter["SecretGatewayFilter"]
        cJwtConverter["CognitoJwtAuthenticationConverter"]
    end
    cRoomsService["ms-hotel-rooms"]
    cSns["SNS"]
    cKafka["Kafka"]
    cDynamo["DynamoDB KPI"]

    cReservationCtrl --> cReservationSvc
    cRoomCtrl --> cRoomSvc
    cPaymentCtrl --> cPaymentSvc
    cDashboardCtrl --> cDashboardSvc
    cReservationSvc --> cSnsPublisher
    cReservationSvc --> cKafkaPublisher
    cReservationSvc --> cRoomSvc
    cRoomSvc --> cRoomsClient
    cPaymentSvc --> cRoomSvc
    cPaymentSvc --> cKafkaPublisher
    cDashboardSvc --> cKpiRepository
    cDashboardSvc --> cRoomSvc
    cRoomsClient --> cRoomsService
    cSnsPublisher --> cSns
    cKafkaPublisher --> cKafka
    cKpiRepository --> cDynamo
    cSecurityConfig --> cGatewayFilter
    cSecurityConfig --> cJwtConverter
    cGatewayFilter -.-> cReservationCtrl
    cJwtConverter -.-> cReservationCtrl
```

## Componentes y capas

| Componente | Capa/tipo | Responsabilidad |
|---|---|---|
| Controllers | API | Exponen recursos REST y traducen respuestas HTTP. |
| `ReservationService` | Aplicación | Valida reserva, deriva el total, fuerza el alcance del huésped y publica SNS/Kafka. |
| `RoomService` | Aplicación/adaptador | Reenvía catálogo y consultas de reservas a Rooms; envía operaciones CRUD. |
| `PaymentService` | Aplicación | Comprueba propiedad, estado e importe antes de publicar `payment.requested`. |
| `DashboardService` | Aplicación | Combina métricas DynamoDB con ocupación obtenida desde Rooms. |
| `ReservationEventPublisher` | Integración | Publica mensajes con atributo `type` en el topic SNS. |
| `HotelEventPublisher` | Integración | Publica eventos JSON con `eventId`, `type`, `occurredAt` y `body` en Kafka. |
| `DashboardRepository` | Datos | Lee item diario y feed de actividad con GetItem/Query. |
| `SecurityConfig` | Seguridad | Configura CORS, resource server JWT y acceso HTTP. |
| `SecretGatewayFilter` | Seguridad | Rechaza rutas privadas si falta o no coincide `X-Secret-Gateway`. |
| `CognitoJwtAuthenticationConverter` | Seguridad | Convierte `cognito:groups` a authorities Spring. |
| DTOs | Contrato | Validan y modelan requests/responses sin exponer entidades del servicio Rooms. |

## Rutas principales

| Método y ruta | Autorización |
|---|---|
| `GET /api/health` | Pública |
| `GET /api/v1/rooms/**` | Lectura pública |
| `POST`, `PUT`, `DELETE /api/v1/rooms/**` | ADMIN |
| `GET /api/v1/reservations` y `GET /:id` | HUESPED, RECEPCIONISTA o ADMIN; huésped restringido a sus datos |
| `POST /api/v1/reservations` | Usuario autenticado |
| `PATCH /api/v1/reservations/:id/status` | RECEPCIONISTA o ADMIN |
| `POST /api/v1/payments` | Usuario autenticado; reserva propia para HUESPED |
| `GET /api/v1/admin/dashboard` | ADMIN |

## Persistencia

El BFF no realiza CRUD SQL directo de habitaciones/reservas. Su único acceso directo a almacenamiento de datos es la lectura de `hotel-kpi-dashboard` mediante el rol IAM de EC2. La escritura de reserva/pago la realizan servicios downstream.
