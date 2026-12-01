# Flujos principales de la aplicación

## 1. Inicio de sesión

1. El usuario abre el frontend alojado en Vercel.
2. La aplicación inicia OIDC con Cognito y vuelve al mismo origen después de autenticar.
3. El frontend obtiene roles desde el claim `cognito:groups`.
4. Para una ruta protegida, Axios envía `Authorization: Bearer <id_token>` al API Gateway.
5. API Gateway integra con el BFF y agrega `X-Secret-Gateway`.
6. El BFF valida el JWT, el emisor y los roles; rechaza la solicitud si falta la autorización requerida.

<!-- mermaid-checked: no \n, no em-dash/en-dash, no {} in labels, subgraphs are id["label"], arrows are -->|"label"|, all subgraphs closed by end, ids unique -->
```mermaid
flowchart TD
    fUser["Usuario"]
    fWeb["Frontend Vercel"]
    fCognito["Amazon Cognito"]
    fGateway["API Gateway"]
    fBff["BFF en EC2"]
    fUser --> fWeb
    fWeb -->|"Inicio OIDC"| fCognito
    fCognito -->|"ID token"| fWeb
    fWeb -->|"HTTPS con JWT"| fGateway
    fGateway -->|"Agrega secreto"| fBff
    fBff -->|"Valida JWT y roles"| fBff
    fBff -->|"Respuesta"| fWeb
```

## 2. Catálogo y CRUD de habitaciones

### Consulta pública

1. El frontend consulta `GET /api/v1/rooms` en el BFF.
2. El BFF reenvía la consulta al `ms-hotel-rooms` privado en EC2.
3. Rooms consulta las habitaciones en Supabase mediante JPA.
4. La respuesta vuelve por BFF y API Gateway al frontend.

### Administración

1. ADMIN envía `POST`, `PUT` o `DELETE` al BFF.
2. El BFF exige JWT válido, secreto de gateway y `ROLE_ADMIN`.
3. El BFF delega el CRUD a Rooms.
4. Rooms escribe en PostgreSQL. El DELETE usa baja lógica.

## 3. Crear reserva

1. El huésped elige una habitación disponible y envía fechas y número de huéspedes.
2. El BFF verifica habitación, disponibilidad y fechas; calcula el total a partir del precio vigente.
3. El BFF crea el identificador de reserva, publica `reservation.requested` a SNS y responde `202 Accepted`.
4. SNS entrega el evento a la cola SQS de reservas.
5. `reservation-recorder` procesa la cola, inserta la reserva en Supabase y ocupa la habitación dentro de la transacción.
6. Tras confirmar la escritura, la Lambda envía la confirmación al agregador KPI; la actividad aparece como confirmada en DynamoDB.
7. El consumer Kafka registra el evento de solicitud en su grupo de analítica/auditoría, según el evento y el grupo.
8. El frontend consulta de nuevo las reservas; el huésped verá solamente registros asociados a su `sub`.

<!-- mermaid-checked: no \n, no em-dash/en-dash, no {} in labels, subgraphs are id["label"], arrows are -->|"label"|, all subgraphs closed by end, ids unique -->
```mermaid
flowchart TD
    Guest["Huesped autenticado"]
    Web["Frontend React"]
    Gateway["API Gateway"]
    BFF["BFF valida y calcula total"]
    SNS["SNS reservation topic"]
    SQS["SQS reservation queue"]
    Recorder["Lambda reservation recorder"]
    DB[("Supabase PostgreSQL")]
    KPI["Lambda metric aggregator"]
    Dynamo[("DynamoDB KPI")]
    Guest --> Web
    Web -->|"POST reservation"| Gateway
    Gateway --> BFF
    BFF -->|"202 y evento"| SNS
    SNS --> SQS
    SQS --> Recorder
    Recorder -->|"transaccion SQL"| DB
    Recorder --> KPI
    KPI --> Dynamo
    Web -->|"refresca listado"| Gateway
```

La respuesta `202` significa aceptada para procesamiento; no significa que la fila ya esté visible en Supabase.

## 4. Consultar reservas y cambiar estado

### Listado

1. El frontend pide `GET /api/v1/reservations`.
2. El BFF obtiene el JWT y aplica alcance:
   - HUESPED: fuerza `guestId` igual al `sub`.
   - RECEPCIONISTA o ADMIN: permite consulta global y filtros.
3. El BFF delega la lectura a `ms-hotel-rooms`.
4. Rooms consulta Supabase y devuelve la página limitada de resultados.

### Cambio

1. RECEPCIONISTA o ADMIN solicita un estado permitido al BFF.
2. El BFF verifica rol, publica `reservation.status-changed` en SNS y responde `202`.
3. SNS enruta a la cola SQS correspondiente.
4. El updater actualiza la reserva y, para cancelación o check-out, libera la habitación según la lógica implementada.
5. Una confirmación alimenta el agregador KPI.
6. Se intenta enviar la notificación configurada.

**Correo:** la base de datos y la web reflejaron el cambio en la prueba reportada; el envío con EmailJS todavía falla y requiere diagnóstico en CloudWatch/EmailJS.

## 5. Pago simulado

1. El huésped selecciona una reserva elegible en su panel.
2. El formulario es demostrativo y solo acepta los valores ficticios indicados por la propia interfaz. No se deben ingresar datos de tarjetas personales.
3. El frontend envía únicamente `reservationId` y moneda al BFF; no envía número, expiración ni CVC.
4. El BFF verifica propiedad/estado y toma el importe desde la reserva; publica `payment.requested` en Kafka.
5. El consumer `payment-charge`, con su propio grupo, invoca `payment-charge`.
6. La Lambda persiste `SIMULATED_CHARGED` en Supabase; al responder correctamente, el consumer publica `payment.charge.completed`.
7. El consumer `payment-confirm`, con un grupo diferente, invoca `payment-confirm` y cambia el registro a `CONFIRMED`.
8. Se publica `payment.confirmed`; el consumer KPI actualiza DynamoDB y el consumer de auditoría registra el evento.
9. El BFF lee el agregado de DynamoDB para el panel de administración.

El flujo es eventual y simulado: una respuesta exitosa del endpoint de solicitud significa que el evento fue aceptado, no que exista un cargo real.

## 6. Panel de KPI

1. ADMIN abre Reportes KPI.
2. Cada cinco segundos, React consulta `GET /api/v1/admin/dashboard` en el BFF.
3. El BFF exige ADMIN, lee métricas y actividad directamente desde `hotel-kpi-dashboard` con IAM y consulta habitaciones a Rooms.
4. La API calcula disponibilidad/ocupación a partir del catálogo actual.
5. El frontend representa contadores, ocupación y actividad confirmada.

La lectura productiva del panel y el refresco fueron observados durante la comprobación en Vercel.
