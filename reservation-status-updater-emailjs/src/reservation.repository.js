"use strict";

const { Pool } = require("pg");

let pool;

function getPool() {
  if (!pool) {
    const connectionString = process.env.DATABASE_URL;
    if (!connectionString) {
      throw new Error("Falta la variable de entorno DATABASE_URL");
    }

    pool = new Pool({
      connectionString,
      ssl: process.env.DATABASE_SSL === "false" ? false : { rejectUnauthorized: false },
      max: 1,
    });
  }
  return pool;
}

async function findReservation(client, reservationId) {
  const result = await client.query(
    "SELECT * FROM reservations WHERE id = $1;",
    [reservationId],
  );
  return result.rows[0] ?? null;
}

async function updateStatus(client, reservationId, newStatus, notes) {
  const result = await client.query(
    `UPDATE reservations
        SET status = $2,
            notes = COALESCE($3, notes),
            updated_at = now()
      WHERE id = $1
      RETURNING *;`,
    [reservationId, newStatus, notes ?? null],
  );
  return result.rows[0] ?? null;
}

async function freeRoom(client, roomNumber) {
  if (!roomNumber) {
    return false;
  }

  const result = await client.query(
    `UPDATE rooms
        SET is_available = true
      WHERE room_number = $1
      RETURNING id;`,
    [roomNumber],
  );
  return result.rowCount > 0;
}

module.exports = { getPool, findReservation, updateStatus, freeRoom };
