# Architecture Diagram

Vista de arquitectura del sistema Hotel Boutique 360 basada en los proyectos del workspace. La segunda vista resume las relaciones internas del API BFF; los diagramas C3 por repositorio contienen el detalle particular de cada proyecto.

## Application Architecture

<!-- mermaid-checked: no \n, no em-dash/en-dash, no {} in labels, subgraphs are id["label"], arrows are -->|"label"|, all subgraphs closed by end, ids unique -->
```mermaid
flowchart TD
    subgraph aClient["Client layer"]
        aBrowser["React SPA on Vercel"]
        aIdentity["Amazon Cognito"]
    end
    subgraph aAwsEntry["AWS entry layer"]
        aGateway["Amazon API Gateway"]
        aBff["Spring Boot BFF on EC2"]
    end
    subgraph aServices["AWS service layer on EC2"]
        aRooms["Spring Boot rooms service"]
        aKafka["Kafka KRaft broker"]
        aConsumers["Node.js consumer groups"]
    end
    subgraph aAsync["AWS asynchronous processing"]
        aSns["SNS reservation topic"]
        aSqs["SQS queues"]
        aReservationLambda["Reservation Lambdas"]
        aPaymentLambdas["Payment Lambdas"]
        aAuditLambda["Audit Lambda"]
        aMetricLambda["Metric aggregator Lambda"]
    end
    subgraph aStores["Data stores"]
        aSql[("Supabase PostgreSQL")]
        aAudit[("DynamoDB audit table")]
        aKpi[("DynamoDB KPI table")]
    end
    aEmail["SES or EmailJS provider"]

    aIdentity -->|"OIDC session"| aBrowser
    aBrowser -->|"HTTPS with JWT"| aGateway
    aGateway -->|"Secret header injection"| aBff
    aBff -->|"REST"| aRooms
    aRooms -->|"JPA"| aSql
    aBff -->|"Reservation commands"| aSns
    aSns --> aSqs
    aSqs --> aReservationLambda
    aReservationLambda --> aSql
    aReservationLambda --> aMetricLambda
    aReservationLambda -.->|"Notification attempt"| aEmail
    aBff -->|"Domain events"| aKafka
    aKafka --> aConsumers
    aConsumers --> aPaymentLambdas
    aConsumers --> aAuditLambda
    aConsumers --> aMetricLambda
    aPaymentLambdas --> aSql
    aAuditLambda --> aAudit
    aMetricLambda --> aKpi
    aBff -->|"Direct KPI read"| aKpi
```

### Technology Stack Summary

| Layer | Technology | Version | Purpose |
|---|---|---|---|
| Frontend | React, TypeScript, Vite | See `frontend-hotelboutique360/package.json` | Customer and staff UI. |
| Identity | Amazon Cognito, OIDC | Managed service | Authentication and user groups. |
| API | Spring Boot, Spring Security, Java | Java 21 configured in CI; Spring version from Gradle manifest | BFF endpoints and authorization. |
| Rooms service | Spring Boot, Spring Data JPA, Java | Java 21 configured in CI | Room CRUD and reservation queries. |
| Event consumers | Node.js, KafkaJS | Node version from project/workflow; Kafka image 3.9.0 | Consume event topic and invoke Lambdas. |
| Async functions | AWS Lambda, Node.js | Node.js 22 configured in Lambda workflows | Reservations, payment, audit and KPI updates. |
| Message broker | Apache Kafka | 3.9.0 image in Compose | Event fan-out with independent groups. |
| Managed messaging | SNS and SQS | AWS managed services | Queue reservation and status commands. |
| SQL storage | Supabase PostgreSQL | Managed PostgreSQL | Rooms, reservations and payments. |
| NoSQL storage | Amazon DynamoDB | AWS managed service | Audit and dashboard aggregates. |
| Email | Amazon SES / EmailJS variant | Managed/external service | Notification attempts; status EmailJS delivery unresolved. |

### Data Storage & External Services

Supabase PostgreSQL stores operational room, reservation and payment records. Amazon DynamoDB stores an audit event table and a separate KPI/activity table. Kafka carries application events; SNS and SQS route reservation commands. Cognito provides identity, API Gateway provides the HTTP entry, and email code uses SES or the EmailJS variant depending on which Lambda is deployed.

### Key Architectural Decisions

- The BFF is the policy and aggregation boundary between the browser and internal services.
- Reservation writes are asynchronous; `202 Accepted` is not a promise that persistence has completed.
- Payment is explicitly simulated. The frontend does not send its demo card fields to the BFF.

## Component Relationships

<!-- mermaid-checked: no \n, no em-dash/en-dash, no {} in labels, subgraphs are id["label"], arrows are -->|"label"|, all subgraphs closed by end, ids unique -->
```mermaid
flowchart LR
    subgraph cPresentation["Presentation"]
        cReservationController["ReservationController"]
        cRoomController["RoomController"]
        cPaymentController["PaymentController"]
        cDashboardController["DashboardController"]
        cHealthController["HealthCheckController"]
    end
    subgraph cBusiness["Business logic"]
        cReservationService["ReservationService"]
        cRoomService["RoomService"]
        cPaymentService["PaymentService"]
        cDashboardService["DashboardService"]
    end
    subgraph cAdapters["Application adapters"]
        cReservationPublisher["ReservationEventPublisher"]
        cHotelPublisher["HotelEventPublisher"]
        cRoomsClient["Rooms RestClient"]
        cDashboardRepository["DashboardRepository"]
    end
    subgraph cCrosscutting["Cross cutting"]
        cJwt["Cognito JWT converter"]
        cGatewayFilter["Gateway secret filter"]
        cSecurity["Spring Security configuration"]
    end

    cReservationController --> cReservationService
    cRoomController --> cRoomService
    cPaymentController --> cPaymentService
    cDashboardController --> cDashboardService
    cReservationService --> cReservationPublisher
    cReservationService --> cHotelPublisher
    cReservationService --> cRoomService
    cRoomService --> cRoomsClient
    cPaymentService --> cRoomService
    cPaymentService --> cHotelPublisher
    cDashboardService --> cDashboardRepository
    cDashboardService --> cRoomService
    cSecurity --> cGatewayFilter
    cSecurity --> cJwt
    cGatewayFilter -.-> cReservationController
    cJwt -.-> cReservationController
```

### Component Inventory

| Component | Layer | Type | Responsibility |
|---|---|---|---|
| ReservationController | Presentation | REST controller | Create, list, retrieve and request status changes. |
| RoomController | Presentation | REST controller | Public room reads and ADMIN-only CRUD. |
| PaymentController | Presentation | REST controller | Accept authenticated simulated payment requests. |
| DashboardController | Presentation | REST controller | ADMIN-only dashboard API. |
| ReservationService | Business logic | Service | Validate booking, derive price, enforce guest scope and publish events. |
| RoomService | Business logic/integration | Service | Delegate room and reservation operations to Rooms. |
| PaymentService | Business logic | Service | Check owner/status and publish payment event. |
| DashboardService | Business logic | Service | Combine DynamoDB KPI snapshot with room occupancy. |
| ReservationEventPublisher | Integration | SNS client | Publish reservation/status messages with SNS attributes. |
| HotelEventPublisher | Integration | Kafka producer | Publish keyed domain events to the hotel topic. |
| DashboardRepository | Data access | DynamoDB repository | Read metrics item and activity feed. |
| SecurityConfig and filters | Cross-cutting | Security configuration | CORS, JWT resource-server validation and gateway secret check. |
