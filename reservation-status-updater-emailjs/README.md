# reservation-status-updater-emailjs

Lambda nueva e independiente del `reservation-status-updater` existente. Sigue la
estructura del `reservation-recorder` y usa su integración original con EmailJS.

## Comportamiento

Consume eventos `reservation.status-changed` desde SQS, actualiza la fila existente
en `reservations` y, para `CHECKED_OUT` o `CANCELADA`, marca la habitación disponible
en `rooms`. Tras confirmar la transacción en Supabase, invoca `metric-aggregator`
con `reservation.status-applied`; así la actividad del panel queda confirmada y se
actualizan los contadores. Después intenta enviar el aviso a `guest_email` mediante
EmailJS.

El handler acepta tanto entrega SNS directa (`RawMessageDelivery=true`) como el
envoltorio SNS (`RawMessageDelivery=false`). No crea tablas.

## AWS propuesto

- Lambda: `reservation-status-updater-emailjs`
- Runtime: Node.js 22.x
- Handler: `index.handler`
- Cola nueva: `reservation-status-emailjs` (Standard)
- Topic SNS existente: `hotel-reservation-events`
- Suscripción SNS → SQS: FilterPolicy `{"type":["reservation.status-changed"]}`,
  con scope `MessageAttributes`
- Trigger Lambda: SQS `reservation-status-emailjs`, batch size `1`
- Timeout Lambda recomendado: 30 segundos
- Visibility timeout SQS recomendado: 360 segundos

La cola nueva recibe una copia de cada evento que cumpla el filtro. Mientras la
suscripción antigua siga activa, SNS también enviará el evento a `reservation-status`.
Cuando el flujo nuevo esté validado, desactiva la suscripción/mapping antiguo para
evitar actualizaciones y correos duplicados si el updater anterior vuelve a consumir.

El rol de ejecución necesita permiso de lectura/borrado SQS sobre la cola nueva,
escritura de logs en CloudWatch, acceso de red a Supabase y EmailJS, y
`lambda:InvokeFunction` sobre la función `metric-aggregator`. No se requieren access
keys de AWS en variables de entorno.

## Variables de entorno

Configúralas en Lambda usando los mismos valores válidos de `reservation-recorder`;
no copies valores secretos al repositorio:

| Variable | Uso |
|---|---|
| `DATABASE_URL` | Conexión PostgreSQL de Supabase |
| `DATABASE_SSL` | Usa `true` para Supabase |
| `EMAILJS_PRIVATE_KEY` | Clave privada de EmailJS |
| `EMAILJS_PUBLIC_KEY` | Clave pública de EmailJS |
| `EMAILJS_SERVICE_ID` | Servicio de EmailJS |
| `EMAILJS_TEMPLATE_ID` | Plantilla de EmailJS |
| `NOTIFY_MODE` | `emailjs` para enviar correos; `log` para registrar el aviso |
| `KPI_METRICS_LAMBDA_FUNCTION_NAME` | Nombre de la Lambda KPI, normalmente `metric-aggregator` |

El destinatario se obtiene de `reservations.guest_email`. La plantilla EmailJS
recibe `to_email`, `email`, `recipient`, `message`, `text`, `subject` y `hotel_name`.
`changedAt` debe venir en el evento de estado; se usa para vincular la confirmación
con la actividad provisional original y evitar crear una actividad distinta.

La carpeta `reservation-status-updater-emailjs` no está incluida en el workflow que
despliega el updater antiguo. Hasta que se agregue un workflow para esta Lambda, hay
que volver a empaquetar y subir esta carpeta a `reservation-status-updater-emailjs`.

## Pruebas y ZIP

Desde esta carpeta:

```bash
npm install
npm test
npm install --omit=dev
```

Para subir a Lambda, comprime `index.js`, `src/`, `node_modules/` y `package.json`
desde esta carpeta, de modo que `index.js` quede en la raíz del ZIP. No incluyas
`test/` ni el archivo ZIP dentro del ZIP.
