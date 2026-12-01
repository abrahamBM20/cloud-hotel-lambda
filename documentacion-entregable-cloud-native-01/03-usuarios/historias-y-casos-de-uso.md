# Historias de usuario y casos de uso

## Historias de usuario

### HU-01 - Iniciar sesión

**Como** huésped o miembro del personal, **quiero** iniciar sesión con Cognito, **para** acceder a las funciones permitidas para mi grupo.

**Criterios de aceptación**

- Cognito completa el inicio de sesión y devuelve al usuario a la aplicación.
- El frontend envía el token a la API para rutas protegidas.
- El backend rechaza tokens inválidos o sin autorización suficiente.

### HU-02 - Explorar habitaciones

**Como** visitante o huésped, **quiero** ver habitaciones y su disponibilidad, **para** elegir dónde alojarme.

**Criterios de aceptación**

- Se muestran habitación, tipo, precio y disponibilidad.
- La lectura va al BFF y de este a `ms-hotel-rooms`.
- Una habitación no disponible no ofrece la acción de reservar.

### HU-03 - Administrar habitaciones

**Como** ADMIN, **quiero** crear, modificar y retirar habitaciones, **para** mantener actualizado el catálogo.

**Criterios de aceptación**

- Los endpoints de escritura requieren rol ADMIN.
- El borrado es lógico y la habitación eliminada no aparece en el catálogo normal.

### HU-04 - Solicitar una reserva

**Como** HUESPED, **quiero** reservar una habitación disponible indicando fechas y huéspedes, **para** registrar mi estadía.

**Criterios de aceptación**

- El BFF verifica fechas, existencia y disponibilidad de la habitación.
- El precio total se calcula en servidor usando el precio por noche y número de noches.
- La respuesta indica que la solicitud fue aceptada y puede quedar pendiente mientras SNS/SQS/Lambda persisten la reserva.

### HU-05 - Consultar mis reservas

**Como** HUESPED, **quiero** ver mis reservas y estados, **para** revisar mis estadías.

**Criterios de aceptación**

- Solo se devuelven reservas asociadas al `sub` del usuario autenticado.
- La lista se actualiza periódicamente en el cliente.

### HU-06 - Operar reservas

**Como** RECEPCIONISTA, **quiero** consultar y cambiar el estado de una reserva, **para** registrar check-in, check-out o cancelación.

**Criterios de aceptación**

- La operación exige un rol de staff.
- El cambio se procesa de forma asíncrona y el estado persistido se refleja después en la consulta.
- Al cancelar o completar check-out, el servicio actualiza la disponibilidad correspondiente según la lógica implementada.

### HU-07 - Solicitar pago de demostración

**Como** HUESPED, **quiero** enviar una solicitud de pago simulado para una reserva propia, **para** observar el proceso de pago sin mover dinero real.

**Criterios de aceptación**

- El BFF verifica que la reserva pertenezca al usuario y obtiene de ella el importe.
- La solicitud no acepta importe confiado al navegador.
- El procesamiento pasa por dos etapas y termina en `CONFIRMED` en Supabase si ambas Lambdas completan.
- La interfaz informa aceptación/en proceso, no éxito financiero real.

### HU-08 - Revisar actividad y métricas

**Como** ADMIN, **quiero** ver reservas, cancelaciones, pagos confirmados, ocupación y actividad reciente, **para** supervisar la operación.

**Criterios de aceptación**

- Solo ADMIN puede consultar el endpoint del panel.
- El BFF lee métricas/actividad desde DynamoDB y obtiene ocupación desde Rooms.
- La interfaz renueva los datos cada cinco segundos e informa errores de consulta.

### HU-09 - Auditar eventos

**Como** responsable de operación, **quiero** que eventos Kafka se registren en DynamoDB, **para** disponer de evidencia de actividad sin exponer datos personales innecesarios.

**Criterios de aceptación**

- El consumer de auditoría usa su propio grupo Kafka.
- La Lambda rechaza eventos incompletos y evita duplicados por `eventId`.
- Los campos personales configurados se eliminan del payload persistido.

### HU-10 - Recibir notificaciones

**Como** huésped, **quiero** recibir una notificación después de una reserva o cambio de estado, **para** conocer el resultado.

**Criterios de aceptación**

- La notificación se intenta después de confirmar la escritura.
- Si el proveedor falla, la operación de base de datos se conserva y el error queda en logs.
- **Estado actual:** la variante EmailJS de cambio de estado no entregó el correo en la última prueba; este criterio sigue pendiente de validación.

## Casos de uso

| ID | Caso de uso | Actor principal | Sistemas participantes |
|---|---|---|---|
| CU-01 | Autenticarse y cargar el dashboard | HUESPED, RECEPCIONISTA, ADMIN | Vercel, Cognito, API Gateway, BFF |
| CU-02 | Consultar habitaciones | Visitante o usuario | Frontend, API Gateway, BFF, Rooms, Supabase |
| CU-03 | Mantener catálogo de habitaciones | ADMIN | Frontend, BFF, Rooms, Supabase |
| CU-04 | Solicitar y persistir reserva | HUESPED | Frontend, BFF, SNS, SQS, Lambda recorder, Supabase, agregador KPI |
| CU-05 | Consultar reservas propias o globales | HUESPED o staff | Frontend, BFF, Rooms, Supabase |
| CU-06 | Cambiar estado de reserva | RECEPCIONISTA o ADMIN | Frontend, BFF, SNS, SQS, Lambda updater, Supabase |
| CU-07 | Completar pago simulado | HUESPED | Frontend, BFF, Kafka, consumers, Lambdas de pago, Supabase |
| CU-08 | Consultar KPIs y actividad | ADMIN | Frontend, BFF, DynamoDB KPI, Rooms |
| CU-09 | Registrar auditoría de eventos | Proceso automático | Kafka, consumer de auditoría, Lambda audit, DynamoDB audit |
| CU-10 | Enviar correo transaccional | Proceso automático | Lambda, SES o EmailJS según la variante desplegada |
