# Requerimientos no funcionales

Estos requerimientos describen atributos de calidad y restricciones de implementación. Los tiempos de refresco expresamente definidos son comportamiento de la interfaz, no SLA de disponibilidad.

| ID | Categoría | Requerimiento | Evidencia / límite |
|---|---|---|---|
| RNF-01 | Seguridad | El frontend usará Cognito y enviará el JWT al API; el BFF validará firma/emisor y roles. | Spring Resource Server valida el emisor y convierte `cognito:groups` a authorities. |
| RNF-02 | Seguridad | El secreto de integración `X-Secret-Gateway` no se almacenará ni expondrá en el bundle del frontend. | El filtro del BFF lo espera en las rutas privadas; API Gateway debe inyectarlo. |
| RNF-03 | Seguridad | El acceso de `ms-hotel-rooms`, Supabase, DynamoDB, SNS, SQS y Lambdas se realizará desde servicios autorizados, no desde el navegador. | Las credenciales y permisos pertenecen a los servicios/roles de ejecución. |
| RNF-04 | Autorización | Las operaciones administrativas y de recepción respetarán roles distintos; el acceso a reservas de huéspedes se limitará al propietario. | `ADMIN`, `RECEPCIONISTA`, `HUESPED`; el BFF aplica el filtro por `sub`. |
| RNF-05 | Privacidad | El evento de auditoría reducirá datos personales antes de guardarse en DynamoDB. | El logger excluye campos identificativos y notas definidos en el handler. |
| RNF-06 | Integridad | Escrituras relacionadas de reservas y pagos deberán mantener transacciones SQL donde corresponda. | Lambdas usan transacciones para persistencia; los mensajes asíncronos crean consistencia eventual. |
| RNF-07 | Idempotencia | Reintentos de eventos no deben duplicar pagos ni métricas confirmadas. | Clave estable de pago, restricciones SQL, marcador transaccional DynamoDB y condición de escritura de auditoría. |
| RNF-08 | Disponibilidad | El BFF, microservicio, broker y consumers deberán reiniciarse automáticamente tras una salida del proceso. | Docker Compose y contenedores usan políticas de reinicio; no se declara un porcentaje de disponibilidad. |
| RNF-09 | Operabilidad | Los componentes tendrán health checks o logs que permitan diagnosticar fallas. | Health endpoint BFF; health endpoints de consumers; CloudWatch Logs para Lambdas. |
| RNF-10 | Rendimiento percibido | El panel KPI consultará el BFF cada cinco segundos. | Intervalo implementado y observado en producción; no implica latencia garantizada de extremo a extremo. |
| RNF-11 | Consistencia | El usuario verá que una reserva o pago fue aceptado/en proceso hasta que las confirmaciones asíncronas se reflejen. | Endpoints de creación responden `202`; la reserva puede persistirse después de la respuesta. |
| RNF-12 | Compatibilidad | El API admitirá CORS para los orígenes web autorizados y métodos usados por la aplicación. | La lista de origen del BFF incluye Vercel y localhost. La configuración de API Gateway debe coincidir. |
| RNF-13 | Mantenibilidad | Los proyectos separarán responsabilidades por frontend, API, catálogo, Lambdas y consumers, con despliegues independientes. | Repositorios y workflows separados. |
| RNF-14 | Portabilidad de secretos | Los secretos de despliegue y conexión se gestionarán como secrets de GitHub/AWS, no como valores versionados. | No copiar valores privados al paquete documental. |
| RNF-15 | Seguridad financiera | El pago seguirá siendo de demostración y no enviará información bancaria a AWS o Supabase. | El backend acepta identificador de reserva y moneda; el estado es `SIMULATED`. No utilizar tarjetas personales. |
| RNF-16 | Recuperación de errores | Si el proveedor de correo falla después del commit SQL, se preservará la actualización y se registrará el error. | Comportamiento best-effort implementado; entrega EmailJS pendiente de corregir. |
