# C4 C3 - Microservicio ms-hotel-rooms

## Responsabilidad

Servicio Spring Boot desplegado en EC2. Administra habitaciones y expone la lectura síncrona de reservas. El BFF es responsable de autenticación/autorización; este servicio debe permanecer accesible solo desde la red de aplicación.

<!-- mermaid-checked: no \n, no em-dash/en-dash, no {} in labels, subgraphs are id["label"], arrows are -->|"label"|, all subgraphs closed by end, ids unique -->
```mermaid
flowchart LR
    cBff["cloud-hotel-bff"]
    subgraph cApi["Capa de API"]
        cRoomController["RoomController"]
        cReservationController["ReservationController"]
        cHealthController["HealthCheckController"]
    end
    subgraph cPersistence["Persistencia JPA"]
        cRoomRepository["RoomRepository"]
        cReservationRepository["ReservationRepository"]
        cRoomEntity["Room entity"]
        cReservationEntity["Reservation entity"]
    end
    cPostgres[("Supabase PostgreSQL")]
        cProbe["Health probe"]

    cBff -->|"REST interno"| cRoomController
    cBff -->|"REST interno"| cReservationController
    cRoomController --> cRoomRepository
    cReservationController --> cReservationRepository
    cRoomRepository --> cRoomEntity
    cReservationRepository --> cReservationEntity
    cRoomEntity -->|"JPA"| cPostgres
    cReservationEntity -->|"JPA query"| cPostgres
    cProbe --> cHealthController
```

## Componentes y capas

| Componente | Capa/tipo | Responsabilidad |
|---|---|---|
| `RoomController` | API | CRUD de habitaciones; valida DTO y usa el repositorio. |
| `ReservationController` | API/consulta | Busca reservas por estado, número de habitación, `guestId`, id y límite. |
| `HealthCheckController` | Operación | Proporciona comprobación de salud. |
| `RoomRepository` | Datos | Persistencia JPA de habitaciones. |
| `ReservationRepository` | Datos | Consulta paginada y parametrizada de reservas. |
| `Room` | Entidad | Mapea habitación y disponibilidad; usa baja lógica mediante `is_deleted`. |
| `Reservation` | Entidad | Mapea datos relacionales de una reserva. |
| Supabase PostgreSQL | Datos | Guarda habitaciones y reservas junto al resto de datos del dominio. |

## Particularidad de capas

En las fuentes revisadas, los controllers llaman directamente a repositorios; no hay una capa Service separada en este microservicio. Las escrituras de reservas no se realizan desde Rooms: las procesa la Lambda `reservation-recorder`. Rooms consulta la tabla compartida para que el BFF pueda devolver las reservas.
