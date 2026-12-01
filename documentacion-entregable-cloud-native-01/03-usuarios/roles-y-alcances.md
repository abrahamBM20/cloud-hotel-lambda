# Roles y alcances

Los roles de negocio provienen del claim `cognito:groups` del JWT. El nombre `GUEST` en el frontend es un estado local para una sesión no autenticada; no equivale al grupo Cognito `HUESPED`.

| Actor / rol | Autenticación | Lectura | Escritura y acciones | Restricciones |
|---|---|---|---|---|
| Visitante no autenticado | No | Catálogo público y health check. | No puede crear reservas ni solicitar pagos. | No accede a vistas de staff ni administración. |
| HUESPED | Cognito | Catálogo y sus propias reservas. | Solicita reserva y pago simulado para una reserva propia elegible. | El BFF fuerza `guestId = sub` del token. No cambia estados ni administra habitaciones. |
| RECEPCIONISTA | Cognito | Catálogo y listado global de reservas. | Solicita cambios de estado de reservas, incluyendo check-in, check-out o cancelación según estados aceptados por el servicio. | No tiene CRUD de habitaciones ni acceso al panel KPI ADMIN. |
| ADMIN | Cognito | Catálogo, listado global de reservas y panel KPI. | CRUD de habitaciones y cambios de estado; puede iniciar operaciones disponibles para usuarios autenticados. | Las acciones siguen siendo validadas por el BFF aunque la interfaz oculte controles. |

## Matriz de autorización observada en el BFF

| Operación | Visitante | HUESPED | RECEPCIONISTA | ADMIN |
|---|---:|---:|---:|---:|
| `GET /api/health` | Sí | Sí | Sí | Sí |
| `GET /api/v1/rooms/**` | Sí | Sí | Sí | Sí |
| `POST`, `PUT`, `DELETE /api/v1/rooms/**` | No | No | No | Sí |
| `GET /api/v1/reservations` | No | Sí, propias | Sí, globales | Sí, globales |
| `GET /api/v1/reservations/{id}` | No | Sí, si pertenece al usuario | Sí | Sí |
| `POST /api/v1/reservations` | No | Sí | Sí | Sí |
| `PATCH /api/v1/reservations/{id}/status` | No | No | Sí | Sí |
| `POST /api/v1/payments` | No | Sí, reserva propia | Sí | Sí |
| `GET /api/v1/admin/dashboard` | No | No | No | Sí |

La tabla resume las anotaciones `PreAuthorize` y el comportamiento de filtrado del BFF. Además, las rutas privadas requieren el secreto de integración que API Gateway agrega. CORS por sí solo no constituye autorización.

## Responsabilidades por rol

### ADMIN

- Crear, editar y eliminar habitaciones; la eliminación es lógica.
- Consultar todas las reservas y revisar KPIs/actividad administrativa.
- Ejecutar acciones de staff permitidas por el BFF.

### RECEPCIONISTA

- Consultar reservas para la operación diaria.
- Cambiar estados de reservas.
- No puede modificar el catálogo ni acceder a los KPI exclusivos de ADMIN.

### HUESPED

- Consultar disponibilidad y detalles del catálogo.
- Crear una solicitud de reserva.
- Consultar sus reservas y pedir un pago simulado asociado a una de ellas.
- No puede usar filtros para ver reservas ajenas ni modificar reservas de terceros.
