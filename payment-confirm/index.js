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
  if (!source || source.type !== "payment.charge.completed" || !source.body) {
    throw new Error("Expected payment.charge.completed event");
  }
  if (!source.body.paymentId || source.body.status !== "SIMULATED_CHARGED"
      || source.body.mode !== "SIMULATED") {
    throw new Error("Payment confirmation requires a completed simulated charge");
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
    const updated = await client.query(
      `UPDATE payments
          SET status = 'CONFIRMED',
              charge_reference = COALESCE($2, charge_reference),
              updated_at = now()
        WHERE payment_id = $1 AND status = 'SIMULATED_CHARGED'
        RETURNING payment_id, reservation_id, amount, currency, status`,
      [payment.paymentId, payment.chargeReference || null],
    );
    let result = updated.rows[0];
    if (!result) {
      const existing = await client.query(
        `SELECT payment_id, reservation_id, amount, currency, status
           FROM payments WHERE payment_id = $1 FOR UPDATE`,
        [payment.paymentId],
      );
      result = existing.rows[0];
      if (!result || result.status !== "CONFIRMED") {
        throw new Error(`Payment ${payment.paymentId} is missing or not charged`);
      }
    }
    await client.query("COMMIT");
    transactionStarted = false;
    return {
      paymentId: result.payment_id,
      reservationId: result.reservation_id,
      amount: Number(result.amount),
      currency: result.currency,
      status: result.status,
      mode: "SIMULATED",
    };
  } catch (error) {
    if (transactionStarted) {
      try {
        await client.query("ROLLBACK");
      } catch (rollbackError) {
        throw new AggregateError([error, rollbackError], "Payment confirmation failed and rollback failed");
      }
    }
    throw error;
  } finally {
    client.release();
  }
}

module.exports = { handler };
