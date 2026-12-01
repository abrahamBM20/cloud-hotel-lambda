"use strict";

const repo = require("./reservation.repository");
const notifier = require("./notifier");
const { InvokeCommand, LambdaClient } = require("@aws-sdk/client-lambda");

const MESSAGE_TYPE = "reservation.status-changed";
const lambdaClient = new LambdaClient({ region: process.env.AWS_REGION || "us-east-1" });
const VALID_STATUSES = new Set([
  "PENDIENTE",
  "CONFIRMADA",
  "CHECKED_IN",
  "CHECKED_OUT",
  "CANCELADA",
]);
const RELEASES_ROOM = new Set(["CHECKED_OUT", "CANCELADA"]);

function validateRequest(body) {
  const reservationId = body?.reservationId;
  const newStatus = String(body?.newStatus ?? "").trim().toUpperCase();

  if (!reservationId || !newStatus) {
    throw new Error("Se espera {reservationId, newStatus, notes?, changedBy?, changedAt?}");
  }
  if (!VALID_STATUSES.has(newStatus)) {
    throw new Error(`Estado de reserva no soportado: ${newStatus}`);
  }

  const changedAt = body?.changedAt;
  if (!changedAt || Number.isNaN(new Date(changedAt).getTime())) {
    throw new Error("changedAt debe ser una fecha válida para confirmar la actividad KPI");
  }

  return { ...body, newStatus, changedAt };
}

async function changeStatus(input, { publishEvent = publishDashboardEvent } = {}) {
  const request = validateRequest(input);
  const client = await repo.getPool().connect();

  let before;
  let row;
  let roomFreed = false;
  try {
    await client.query("BEGIN");

    before = await repo.findReservation(client, request.reservationId);
    if (!before) {
      throw new Error(`La reserva ${request.reservationId} no existe`);
    }

    row = await repo.updateStatus(
      client,
      request.reservationId,
      request.newStatus,
      request.notes,
    );
    if (!row) {
      throw new Error(`No se pudo actualizar la reserva ${request.reservationId}`);
    }

    if (RELEASES_ROOM.has(request.newStatus)) {
      roomFreed = await repo.freeRoom(client, before.room_number);
    }

    await client.query("COMMIT");
  } catch (error) {
    await client.query("ROLLBACK").catch(() => {});
    console.error("Error al cambiar el estado de la reserva:", error);
    throw error;
  } finally {
    client.release();
  }

  await publishEvent(request, request.newStatus, before.status);

  try {
    await notifier.sendNotice(
      buildNotice(row, request.newStatus),
      row.guest_email,
    );
  } catch (noticeError) {
    console.error("No se pudo enviar el aviso de cambio de estado:", noticeError);
  }

  return {
    reservationId: request.reservationId,
    previousStatus: before.status,
    status: row.status,
    roomFreed,
  };
}

async function publishDashboardEvent(request, newStatus, previousStatus, client = lambdaClient) {
  const functionName = process.env.KPI_METRICS_LAMBDA_FUNCTION_NAME;
  if (!functionName) {
    throw new Error("KPI_METRICS_LAMBDA_FUNCTION_NAME es obligatoria para confirmar la actividad");
  }

  const event = makeDashboardEvent(request, newStatus, previousStatus);
  const result = await client.send(new InvokeCommand({
    FunctionName: functionName,
    InvocationType: "Event",
    Payload: Buffer.from(JSON.stringify(event)),
  }));
  if (result.StatusCode !== 202) {
    throw new Error(`El agregador KPI no aceptó el evento (código ${result.StatusCode})`);
  }
}

function makeDashboardEvent(request, newStatus, previousStatus) {
  return {
    eventId: `${request.reservationId}:status:${newStatus}:${request.changedAt}`,
    type: "reservation.status-applied",
    occurredAt: request.changedAt,
    body: {
      reservationId: request.reservationId,
      newStatus,
      previousStatus,
      changedAt: request.changedAt,
    },
  };
}

function buildNotice(row, newStatus) {
  const guest = row.guest_name ?? "el huésped";
  const room = row.room_number ?? "(sin habitación)";

  if (newStatus === "CHECKED_OUT") {
    return `Check-out de ${guest} en la habitación ${room}.`;
  }
  if (newStatus === "CHECKED_IN") {
    return `Check-in de ${guest} en la habitación ${room}.`;
  }
  if (newStatus === "CANCELADA") {
    return `Reserva cancelada: ${guest} en la habitación ${room}.`;
  }
  return `La reserva ${row.id} de ${guest} pasó a estado ${newStatus}.`;
}

module.exports = {
  MESSAGE_TYPE,
  RELEASES_ROOM,
  VALID_STATUSES,
  buildNotice,
  changeStatus,
  makeDashboardEvent,
  publishDashboardEvent,
  validateRequest,
};
