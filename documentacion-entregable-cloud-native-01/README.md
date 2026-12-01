# Entregable Cloud Native 01 - Documentación del sistema

Paquete documental independiente de los repositorios de código. Describe el sistema Hotel Boutique 360 según la implementación revisada y el comportamiento que se ha comprobado en producción. Fecha de corte: 1 de diciembre de 2026.

## Contenido

1. [Contexto y levantamiento del problema](01-contexto/levantamiento-y-contexto.md)
2. [Requerimientos funcionales](02-requisitos/requerimientos-funcionales.md)
3. [Requerimientos no funcionales](02-requisitos/requerimientos-no-funcionales.md)
4. [Roles y alcances](03-usuarios/roles-y-alcances.md)
5. [Historias de usuario y casos de uso](03-usuarios/historias-y-casos-de-uso.md)
6. [Flujos principales](04-flujos/flujos-principales.md)
7. [Arquitectura general y decisiones](05-arquitectura/arquitectura-general.md)
8. [C4 C2 - sistema completo, ubicado en la sección API/BFF](06-diagramas-c4/api-bff/C2-sistema-completo.md)
9. Diagramas C4 C3 por proyecto:
   - [Frontend React](06-diagramas-c4/frontend/C3-frontend.md)
   - [API BFF](06-diagramas-c4/api-bff/C3-api-bff.md)
   - [Microservicio de habitaciones](06-diagramas-c4/ms-hotel-rooms/C3-ms-hotel-rooms.md)
   - [Lambdas](06-diagramas-c4/cloud-hotel-lambda/C3-lambdas.md)
   - [Kafka y consumers desplegados](06-diagramas-c4/hotel-event-stack/C3-hotel-event-stack.md)
10. [Diagrama general de arquitectura y relaciones](.github/modernize/assessment/engines/facts/architecture-diagram.md)

## Cómo leer el estado de la evidencia

- **Implementado en código**: aparece en el código/configuración del workspace consultado.
- **Comprobado en producción**: fue observado en el sitio desplegado o reportado como funcionando durante las pruebas del proyecto.
- **Pendiente de verificación**: existe código o configuración, pero no se dispone de una prueba suficiente del recorrido real en AWS.

La comprobación reciente en producción mostró inicio de sesión, `API health: UP`, datos del panel KPI y actualización periódica. El administrador vio actividad de reserva y pago. El usuario confirma que el BFF con lectura directa de DynamoDB ya fue desplegado.

## Alcance de los diagramas

El diagrama C2 del sistema completo se incluye una sola vez, en la carpeta documental del proyecto API/BFF. Los C3 muestran las capas internas de cada proyecto.

`ec2-stack` fue solo un ejemplo para orientar el trabajo y no forma parte del proyecto ni del entregable. El componente de Kafka que sí pertenece al sistema está documentado como `hotel-event-stack`.

Las funciones Lambda incluidas en los flujos activos son `reservation-recorder`, `reservation-status-updater-emailjs`, `payment-charge`, `payment-confirm`, `audit-trail-logger` y `metric-aggregator`. No se incluyen `reservation-query` ni la versión anterior `reservation-status-updater`.

Esta carpeta se mantiene en la raíz del repositorio `cloud-hotel-lambda` como documentación del entregable. Es documentación del sistema completo, no código de una función Lambda, y no se incluye en los ZIP de despliegue.

## Nota sobre el correo

La persistencia de cambios de estado en Supabase y su visualización en la web fueron reportadas como funcionando. La entrega del correo de la variante `reservation-status-updater-emailjs` **no está confirmada**: la última prueba indicó que el correo no llegó. Los documentos lo señalan como pendiente, no como una capacidad operativa demostrada.

Los pagos descritos son simulados. No procesan tarjetas ni dinero real.

## Glosario breve

- **API:** punto de comunicación entre la aplicación web y los servicios.
- **BFF:** API propia de esta aplicación; valida quién puede hacer cada acción y coordina otros servicios.
- **Evento:** mensaje que informa que ocurrió algo, por ejemplo una solicitud de reserva.
- **SNS y SQS:** servicios de AWS que envían y guardan mensajes para procesarlos después.
- **Lambda:** función pequeña que AWS ejecuta cuando recibe un mensaje o una solicitud.
- **Kafka consumer:** proceso que escucha eventos de Kafka y los deriva a la función que corresponde.
- **Idempotencia:** protección para que procesar el mismo mensaje más de una vez no duplique el resultado.
- **Supabase:** base de datos SQL donde se guardan habitaciones, reservas y pagos.
- **DynamoDB:** base de datos NoSQL usada para auditoría y los datos del panel KPI.
