# Arquitectura general

## Vista lógica

| Capa | Proyecto/servicio | Responsabilidad |
|---|---|---|
| Presentación | `frontend-hotelboutique360` en Vercel | UI React, login OIDC, controles de rol, catálogo, reservas, pago de demostración y panel KPI. |
| Entrada HTTP | Amazon API Gateway | Punto de entrada desde el navegador, integración HTTP con el BFF y cabecera secreta de gateway. |
| Identidad | Amazon Cognito | Pool de usuarios, autenticación OIDC y grupos que el BFF interpreta como roles. |
| API de aplicación | `cloud-hotel-bff` en EC2 | Validación JWT/roles, lógica para reservas/pagos, CRUD delegado, publicación SNS/Kafka y lectura KPI desde DynamoDB. |
| Servicio de dominio | `ms-hotel-rooms` en EC2 | CRUD de habitaciones y consulta síncrona de reservas. Acceso SQL mediante JPA. |
| Mensajería de reservas | Amazon SNS y dos colas SQS por tipo de evento | Desacopla solicitud de reserva y cambio de estado del proceso HTTP. |
| Procesamiento de reserva | Lambdas `reservation-recorder` y updater configurado | Persisten/actualizan reservas y disponibilidad en Supabase; realizan el intento de notificación. |
| Eventos y pagos | Kafka KRaft y consumers Node.js en EC2 | Distribuye eventos a grupos independientes y activa Lambdas de pago, auditoría y KPI. |
| Procesamiento de pagos | Lambdas `payment-charge` y `payment-confirm` | Implementan las dos etapas del pago simulado y persisten su estado. |
| SQL | Supabase PostgreSQL | Fuente relacional para habitaciones, reservas y pagos. |
| Auditoría/KPI | DynamoDB | `hotel-event-audit` conserva eventos auditables; `hotel-kpi-dashboard` guarda agregados y actividad para el dashboard. |
| Correo | Amazon SES y variante EmailJS | El recorder tiene implementación SES; el updater EmailJS actualizó DB pero no entregó correo en la última prueba. |

## Límites de datos

- Habitaciones: las administra `ms-hotel-rooms` en Supabase.
- Reservas: lectura síncrona mediante BFF → Rooms; creación y cambios de estado por SNS → SQS → Lambda → Supabase.
- Pagos: se registran en la tabla SQL `payments`; el importe se obtiene de la reserva.
- Auditoría: Lambda `audit-trail-logger` guarda eventos sanitizados en DynamoDB.
- KPI: `metric-aggregator` actualiza tabla DynamoDB; el BFF la consulta directamente. Ocupación se obtiene de las habitaciones, no del agregador.

## Decisiones arquitectónicas

1. **BFF como puerta de autorización:** el frontend no invoca microservicios, Lambdas ni bases de datos. El BFF valida JWT/grupos y reenvía a los servicios internos.
2. **Lectura y escritura de reservas separadas:** lectura síncrona desde Rooms; escrituras asíncronas por SNS/SQS para reducir acoplamiento del request HTTP.
3. **Kafka para fan-out de eventos:** varios consumer groups independientes pueden procesar el mismo tópico sin competir entre sí.
4. **SQL y NoSQL con propósitos distintos:** Supabase conserva datos operacionales transaccionales; DynamoDB mantiene auditoría y datos de panel.
5. **Pago de demostración:** los estados simulan cargo y confirmación; no hay pasarela de pago real.

## Despliegue por proveedor

| Proveedor | Componentes |
|---|---|
| Vercel | SPA React de cliente. |
| Amazon Web Services | API Gateway, Cognito, EC2 con BFF/Rooms/Kafka/consumers, SNS, SQS, Lambda, SES y DynamoDB. |
| Supabase | PostgreSQL para habitaciones, reservas y pagos. |
| EmailJS | Proveedor externo opcional usado por la variante EmailJS del updater de estado; entrega pendiente de resolver. |
| GitHub | Repositorios y workflows de CI/CD. |

## Fronteras y precauciones operativas

- Mantener `ms-hotel-rooms` en red interna; el BFF debe ser quien aplique autorización.
- No publicar en Security Group los puertos de Kafka, UI Kafka ni health checks de consumers.
- No incluir secretos, tokens de acceso, credenciales de DB o credenciales AWS en Vercel o archivos versionados.
- Confirmar la integración de API Gateway con el BFF y la inyección de `X-Secret-Gateway`.
- El despliegue automático no crea necesariamente todos los recursos AWS; roles, tablas, colas, triggers y permisos pueden requerir configuración previa.
- El BFF envía el evento de reserva a SNS y Kafka por separado. Si SNS lo acepta, pero Kafka falla, la reserva puede quedar aceptada y el BFF muestra una advertencia. Guardar y publicar ambos eventos como una sola operación sería una mejora futura; hoy no se promete esa garantía.
- La ruta de correo del updater no se considera resuelta hasta comprobar logs, respuesta del proveedor y recepción real.
