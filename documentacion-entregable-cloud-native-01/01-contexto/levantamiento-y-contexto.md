# Contexto y levantamiento del problema

## Contexto del negocio

Hotel Boutique 360 requiere que huéspedes y personal puedan consultar la oferta de habitaciones y gestionar reservas desde una aplicación web. El personal necesita mantener el catálogo y procesar cambios de estado; administración requiere indicadores y actividad reciente. La solución combina componentes web, servicios en EC2, mensajería administrada, funciones serverless y almacenamiento relacional y NoSQL.

## Problema levantado

La operación hotelera debe coordinar varias responsabilidades que no conviene concentrar en el navegador ni en un único proceso:

1. El huésped necesita consultar habitaciones, crear una reserva y revisar sus propias reservas.
2. El personal necesita consultar reservas y aplicar check-in, check-out o cancelaciones.
3. Administración necesita CRUD del catálogo, un panel de KPIs y una bitácora entendible de eventos.
4. Las escrituras de reservas y los cambios de estado deben persistir en Supabase sin mantener la solicitud web abierta hasta que terminen todos los procesos.
5. El pago es una demostración académica: debe permitir observar un ciclo asíncrono sin cobrar dinero real ni enviar datos de tarjeta a los servicios.
6. La actividad debe poder procesarse y medirse de manera desacoplada mediante Kafka, consumers y Lambdas.
7. La seguridad y los datos deben permanecer detrás del BFF; el frontend no debe conectarse directamente a Supabase, DynamoDB, SNS, SQS o Lambdas.

## Solución implementada

El frontend React se publica en Vercel y llama al API Gateway. El BFF Spring Boot, desplegado en EC2, valida el JWT de Cognito, aplica autorización por grupo y concentra los endpoints para el frontend. El BFF delega el catálogo y las consultas de reservas a `ms-hotel-rooms`, también en EC2.

Las solicitudes de reserva y los cambios de estado se publican en SNS y se enrutan mediante colas SQS hacia Lambdas. Estas escriben en Supabase y emiten confirmaciones para el agregador de métricas. El BFF consulta las métricas y la actividad directamente desde DynamoDB, y obtiene la ocupación actual desde `ms-hotel-rooms`.

En paralelo, el BFF publica eventos de reserva y pago en Kafka. Los consumers Node.js de EC2 usan grupos separados para invocar Lambdas de auditoría, cobro simulado, confirmación de pago y agregación KPI. Supabase es el almacenamiento SQL de habitaciones, reservas y pagos; DynamoDB guarda auditoría y datos agregados para el panel.

## Alcance funcional

### Incluido

- Inicio de sesión OIDC con Amazon Cognito.
- Catálogo público de habitaciones y administración CRUD por ADMIN.
- Solicitud asíncrona de reserva y lectura de reservas.
- Filtro para que cada huésped vea solo reservas asociadas a su `sub` de Cognito.
- Cambios de estado por personal autorizado.
- Pago simulado en dos etapas con estados persistidos en Supabase.
- Actividad de auditoría en DynamoDB y métricas de administración en `hotel-kpi-dashboard`.
- CI/CD de los repositorios configurados para frontend, BFF, rooms, Lambdas y stack de eventos.

### Fuera de alcance o no demostrado

- Cobro real, integración con una pasarela bancaria o manejo de datos de tarjeta real.
- Garantía de entrega del correo de cambio de estado: la última prueba de EmailJS no lo confirmó.
- SLA, rendimiento máximo, disponibilidad porcentual o recuperación ante desastre cuantificados.
- Confirmar desde esta documentación la configuración vigente de cada recurso manual de AWS.

## Supuestos y restricciones

- Región AWS de referencia: `us-east-1`; confirmar la región real de cada recurso al desplegar.
- La EC2 usa un instance profile (`LabRole` en Learner Lab) para acceder a AWS; no se deben incluir credenciales permanentes en el frontend ni en Docker Compose.
- La consistencia de reservas y pagos es eventual: el endpoint puede responder `202 Accepted` antes de que Supabase refleje la escritura.
- La aplicación debe informar aceptación/pendiente y no presentar una solicitud asíncrona como persistida hasta recibir confirmación.
- El BFF es el punto de autorización HTTP. `ms-hotel-rooms` depende de que su red y Security Group lo mantengan como servicio interno.

## Situación de funcionamiento conocida

| Capacidad | Evidencia disponible |
|---|---|
| Frontend y Cognito | Inicio de sesión productivo observado. |
| Frontend hacia API | Health check productivo respondió `UP`. |
| Panel KPI | Métricas y eventos cargaron en producción; el reloj de actualización avanzó en intervalos de cinco segundos. |
| Lectura KPI del BFF | El código consulta DynamoDB directamente; el usuario confirma que esa versión ya fue desplegada. |
| Reserva/pago | La actividad de reserva y pago confirmado apareció en el panel. El pago del sistema es simulado. |
| Cambio de estado y Supabase | El usuario reportó que el estado se guarda y aparece en la web. |
| EmailJS de cambio de estado | Pendiente: la última prueba actualizó la base, pero no entregó el correo. |
| C3 y flujos completos | Documentados a partir del código; no equivalen a una nueva prueba de todos los endpoints o recursos de AWS. |
