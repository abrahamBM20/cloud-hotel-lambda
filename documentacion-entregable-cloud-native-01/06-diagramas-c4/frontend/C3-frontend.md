# C4 C3 - Frontend React

## Responsabilidad

SPA React publicada en Vercel. Presenta vistas según el rol del usuario, inicia autenticación OIDC con Cognito y realiza llamadas HTTP al API Gateway. El frontend no tiene acceso directo a Supabase, DynamoDB, SNS, SQS o Lambdas.

<!-- mermaid-checked: no \n, no em-dash/en-dash, no {} in labels, subgraphs are id["label"], arrows are -->|"label"|, all subgraphs closed by end, ids unique -->
```mermaid
flowchart LR
    cUser["Usuario web"]
    subgraph cUi["Interfaz React"]
        cApp["App y navegacion"]
        cDashboard["DashboardView"]
        cRooms["RoomsView"]
        cReservations["ReservationSummaryPanel"]
        cStaffReservations["ReservationsView"]
        cAdminDashboard["AdminDashboardView"]
        cRoleGuard["RoleGuard y Sidebar"]
        cCheckout["PaymentCheckout"]
    end
    subgraph cApi["Adaptadores y autenticacion"]
        cOidc["react-oidc-context"]
        cAuthConfig["authConfig"]
        cAxios["Axios interceptor"]
        cRoomApi["rooms y reservations API"]
        cPaymentApi["paymentsApi"]
        cKpiApi["adminDashboardApi"]
    end
    cCognito["Amazon Cognito"]
    cGateway["API Gateway"]

    cUser --> cApp
    cApp --> cDashboard
    cApp --> cRooms
    cApp --> cStaffReservations
    cApp --> cAdminDashboard
    cApp --> cRoleGuard
    cDashboard --> cReservations
    cReservations --> cCheckout
    cAuthConfig --> cOidc
    cOidc -->|"Inicio OIDC"| cCognito
    cAxios --> cOidc
    cRooms --> cAxios
    cReservations --> cRoomApi
    cReservations --> cPaymentApi
    cStaffReservations --> cRoomApi
    cAdminDashboard --> cKpiApi
    cRoomApi --> cAxios
    cPaymentApi --> cAxios
    cKpiApi --> cAxios
    cAxios -->|"HTTPS y JWT"| cGateway
```

## Componentes y capas

| Componente | Capa | Responsabilidad |
|---|---|---|
| `App` | Composición/navegación | Selecciona la vista activa y mantiene la sesión con el proveedor OIDC. |
| `DashboardView` | Vista | Presenta dashboard huésped o staff según grupo. |
| `RoomsView` | Vista | Catálogo, reserva desde una habitación y CRUD para ADMIN. |
| `ReservationSummaryPanel` | Vista/componente | Consulta reservas, muestra estados y permite pedir pago simulado al huésped. |
| `ReservationsView` | Vista | Operación de reservas del personal. |
| `AdminDashboardView` | Vista | Métricas, ocupación, actividad y actualización cada cinco segundos. |
| `RoleGuard`, `Sidebar` | Autorización de interfaz | Oculta navegación y protege visualmente la sección KPI. El backend sigue siendo la autoridad de seguridad. |
| `authConfig` | Configuración | Authority, client id, redirect URI y scopes públicos de Cognito. |
| Axios interceptor | Cliente HTTP | Adjunta el ID token a solicitudes privadas. No adjunta el secreto de Gateway. |
| `reservationsApi`, `paymentsApi`, `adminDashboardApi` | Adaptadores HTTP | Mantienen los contratos del BFF por dominio. |
| Vercel | Despliegue | Publica el bundle frontend. |

## Contratos de salida

- Habitaciones: `/api/v1/rooms`.
- Reservas: `/api/v1/reservations` y `/api/v1/reservations/:id/status`.
- Pagos: `/api/v1/payments`, con id de reserva y moneda; no envía tarjeta al backend.
- KPI: `/api/v1/admin/dashboard`.
- Health: `/api/health`.

La variable de URL de la API es pública de configuración; nunca debe contener `X-Secret-Gateway`, credenciales de DB o credenciales AWS.
