# Requerimientos funcionales

Los requerimientos reflejan el comportamiento de la aplicación y sus integraciones actuales. `Pendiente de verificación` significa que el código existe, pero falta evidencia reciente de extremo a extremo en AWS.

| ID | Requerimiento | Criterio de aceptación observable | Estado |
|---|---|---|---|
| RF-01 | El sistema permitirá iniciar y cerrar sesión mediante Cognito. | El usuario es redirigido al flujo de autenticación y vuelve a la aplicación con una sesión válida. | Comprobado en producción |
| RF-02 | El backend validará el JWT y obtendrá los grupos de Cognito para autorizar operaciones. | Un usuario sin rol autorizado recibe denegación en operaciones protegidas. | Implementado; las rutas negativas no se re-probaron en esta revisión |
| RF-03 | El sistema mostrará el catálogo de habitaciones con tipo, precio, disponibilidad y descripción/imagen cuando existan. | La vista puede cargar el catálogo a través del BFF sin conexión directa del navegador a Supabase. | Implementado |
| RF-04 | ADMIN podrá crear, modificar y eliminar habitaciones. | Crear y editar persisten los datos; eliminar aplica baja lógica y la habitación deja de aparecer en el listado normal. | Implementado; CRUD completo requiere prueba reciente |
| RF-05 | Un usuario autenticado podrá solicitar una reserva para una habitación disponible. | El BFF valida fechas y disponibilidad, calcula el total y responde `202 Accepted` con identificador y estado inicial pendiente. | Implementado |
| RF-06 | La solicitud de reserva se procesará asíncronamente. | SNS entrega el evento a SQS; `reservation-recorder` persiste la reserva y actualiza la disponibilidad en Supabase. | Implementado; disponibilidad del recorrido real depende de los recursos AWS |
| RF-07 | Un huésped podrá consultar sus reservas. | El BFF fuerza `guestId` igual al `sub` del JWT y no permite obtener reservas ajenas manipulando filtros. | Implementado; listado de huésped fue reportado funcionando |
| RF-08 | ADMIN y RECEPCIONISTA podrán consultar reservas globales y filtrarlas. | El listado permite filtros por estado, habitación, id y límite, hasta el máximo configurado. | Implementado |
| RF-09 | ADMIN y RECEPCIONISTA podrán solicitar cambios de estado permitidos. | Check-in, check-out, confirmación o cancelación se aceptan de manera asíncrona y la Lambda actualiza Supabase. | Implementado; cambio visible reportado funcionando |
| RF-10 | El sistema notificará cambios de reserva por correo cuando el proveedor esté correctamente configurado. | El mensaje se dirige al correo guardado para el huésped; el fallo del correo queda visible en logs y no revierte la escritura ya confirmada. | Parcial; EmailJS no entregó el correo en la última prueba |
| RF-11 | El huésped podrá solicitar un pago de demostración para una reserva elegible. | El BFF verifica propiedad, estado e importe desde la reserva; el cliente no define el importe final. | Implementado |
| RF-12 | El pago simulado se procesará en dos etapas desacopladas. | `payment-charge` crea estado `SIMULATED_CHARGED`; `payment-confirm` lo cambia a `CONFIRMED` en Supabase. | Implementado; la actividad de pago confirmado apareció en el panel |
| RF-13 | Los eventos de negocio se registrarán en DynamoDB como auditoría. | El consumer de auditoría invoca `audit-trail-logger`; el evento se guarda idempotentemente y se omiten campos personales configurados. | Implementado; escritura de auditoría requiere comprobación independiente |
| RF-14 | El agregador actualizará métricas y actividad administrativa en DynamoDB. | Eventos confirmados actualizan contadores y feed; mensajes repetidos no duplican el conteo. | Implementado; datos del panel comprobados en producción |
| RF-15 | ADMIN podrá consultar KPIs y actividad reciente. | `GET /api/v1/admin/dashboard` combina métricas/actividad desde DynamoDB con ocupación obtenida desde Rooms. | Comprobado en producción |
| RF-16 | El panel administrativo actualizará los datos periódicamente. | La interfaz vuelve a consultar el endpoint cada cinco segundos y presenta errores si una actualización falla. | Comprobado en producción |
| RF-17 | El BFF expondrá una comprobación básica de salud. | `GET /api/health` devuelve estado `UP` cuando el BFF responde. | Comprobado en producción |
| RF-18 | Los consumers Kafka usarán grupos independientes para cada función. | Auditoría, cobro, confirmación y KPI pueden leer cada evento según sus filtros y offsets separados. | Configurado en código; verificación de grupos en broker pendiente |
