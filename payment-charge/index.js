"use strict";

const { Pool } = require("pg");

let pool;
function getPool() {
  if (!process.env.DATABASE_URL) {
    throw new Error("DATABASE_URL is required");
  }
  if (!pool) {
    pool = new Pool({
      connectionString: process.env.DATABASE_URL,
      ssl: process.env.DATABASE_SSL === "false" ? false : { rejectUnauthorized: false },
      max: 1,
    });
  }
  return pool;
}

function getEvent(event) {
  const source = event && event.event ? event.event : event;
  if (!source || source.type !== "payment.requested" || !source.body) {
    throw new Error("Expected payment.requested event");
  }
  const { paymentId, reservationId, amount, currency, mode } = source.body;
  if (!paymentId || !reservationId || !Number.isFinite(Number(amount))
      || Number(amount) <= 0 || !/^[A-Z]{3}$/.test(currency || "") || mode !== "SIMULATED") {
    throw new Error("payment.requested has invalid payment details");
  }
  return source.body;
}

async function handler(event) {
  const payment = getEvent(event);
  const db = getPool();
  const client = await db.connect();
  let transactionStarted = false;
  try {
    await client.query("BEGIN");
    transactionStarted = true;
    await client.query(
      `INSERT INTO payments
         (payment_id, reservation_id, amount, currency, status, charge_reference, created_at, updated_at)
       VALUES ($1, $2, $3, $4, 'SIMULATED_CHARGED', $5, now(), now())
       ON CONFLICT (payment_id) DO NOTHING`,
      [payment.paymentId, payment.reservationId, payment.amount, payment.currency, `SIM-${payment.paymentId}`],
    );
    const result = await client.query(
      `SELECT payment_id, reservation_id, amount, currency, status, charge_reference
         FROM payments WHERE payment_id = $1 FOR UPDATE`,
      [payment.paymentId],
    );
    const stored = result.rows[0];
    if (!stored || stored.reservation_id !== payment.reservationId
        || Number(stored.amount) !== Number(payment.amount) || stored.currency !== payment.currency) {
      throw new Error("paymentId already exists with different payment details");
    }
    await client.query("COMMIT");
    transactionStarted = false;
    return {
      paymentId: stored.payment_id,
      reservationId: stored.reservation_id,
      amount: Number(stored.amount),
      currency: stored.currency,
      status: stored.status,
      chargeReference: stored.charge_reference,
      mode: "SIMULATED",
    };
  } catch (error) {
    if (transactionStarted) {
      try {
        await client.query("ROLLBACK");
      } catch (rollbackError) {
        throw new AggregateError([error, rollbackError], "Payment charge failed and rollback failed");
      }
    }
    throw error;
  } finally {
    client.release();
  }
}

module.exports = { handler };
