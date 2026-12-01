"use strict";

const assert = require("node:assert/strict");
const test = require("node:test");
const repo = require("../src/reservation.repository");
const notifier = require("../src/notifier");
const {
  changeStatus,
  makeDashboardEvent,
  publishDashboardEvent,
} = require("../src/reservation.service");

const request = {
  reservationId: "reservation-1",
  newStatus: "CHECKED_IN",
  changedAt: "2026-06-01T10:00:00.000Z",
  changedBy: "staff@example.test",
  notes: "private",
};

test("builds a stable confirmation event using the original status-change timestamp", () => {
  const event = makeDashboardEvent(request, "CHECKED_IN", "CONFIRMADA");

  assert.equal(event.eventId, "reservation-1:status:CHECKED_IN:2026-06-01T10:00:00.000Z");
  assert.equal(event.type, "reservation.status-applied");
  assert.equal(event.occurredAt, request.changedAt);
  assert.deepEqual(event.body, {
    reservationId: "reservation-1",
    newStatus: "CHECKED_IN",
    previousStatus: "CONFIRMADA",
    changedAt: request.changedAt,
  });
});

test("publishes the confirmation to the configured KPI Lambda asynchronously", async () => {
  const previousFunctionName = process.env.KPI_METRICS_LAMBDA_FUNCTION_NAME;
  let invocation;
  process.env.KPI_METRICS_LAMBDA_FUNCTION_NAME = "metric-aggregator";

  try {
    await publishDashboardEvent(request, "CHECKED_IN", "CONFIRMADA", {
      send: async (command) => {
        invocation = command.input;
        return { StatusCode: 202 };
      },
    });

    assert.equal(invocation.FunctionName, "metric-aggregator");
    assert.equal(invocation.InvocationType, "Event");
    assert.deepEqual(JSON.parse(invocation.Payload.toString()), makeDashboardEvent(
      request,
      "CHECKED_IN",
      "CONFIRMADA",
    ));
  } finally {
    if (previousFunctionName === undefined) {
      delete process.env.KPI_METRICS_LAMBDA_FUNCTION_NAME;
    } else {
      process.env.KPI_METRICS_LAMBDA_FUNCTION_NAME = previousFunctionName;
    }
  }
});

test("publishes KPI confirmation only after the Supabase transaction commits", async () => {
  const original = {
    getPool: repo.getPool,
    findReservation: repo.findReservation,
    updateStatus: repo.updateStatus,
    freeRoom: repo.freeRoom,
    sendNotice: notifier.sendNotice,
  };
  const operations = [];

  repo.getPool = () => ({
    connect: async () => ({
      query: async (sql) => operations.push(sql),
      release: () => operations.push("RELEASE"),
    }),
  });
  repo.findReservation = async () => ({ status: "CONFIRMADA", room_number: "101" });
  repo.updateStatus = async () => ({
    id: request.reservationId,
    status: "CHECKED_IN",
    guest_email: "guest@example.test",
  });
  repo.freeRoom = async () => false;
  notifier.sendNotice = async () => operations.push("NOTICE");

  try {
    await changeStatus(request, {
      publishEvent: async (_request, status, previousStatus) => {
        assert.ok(operations.includes("COMMIT"));
        assert.equal(status, "CHECKED_IN");
        assert.equal(previousStatus, "CONFIRMADA");
        operations.push("KPI_CONFIRMATION");
      },
    });

    assert.ok(operations.indexOf("COMMIT") < operations.indexOf("KPI_CONFIRMATION"));
    assert.ok(operations.indexOf("KPI_CONFIRMATION") < operations.indexOf("NOTICE"));
  } finally {
    repo.getPool = original.getPool;
    repo.findReservation = original.findReservation;
    repo.updateStatus = original.updateStatus;
    repo.freeRoom = original.freeRoom;
    notifier.sendNotice = original.sendNotice;
  }
});

test("fails explicitly when the KPI Lambda name is not configured", async () => {
  const previousFunctionName = process.env.KPI_METRICS_LAMBDA_FUNCTION_NAME;
  delete process.env.KPI_METRICS_LAMBDA_FUNCTION_NAME;

  try {
    await assert.rejects(
      () => publishDashboardEvent(request, "CHECKED_IN", "CONFIRMADA", { send: async () => ({ StatusCode: 202 }) }),
      /KPI_METRICS_LAMBDA_FUNCTION_NAME es obligatoria/,
    );
  } finally {
    if (previousFunctionName !== undefined) {
      process.env.KPI_METRICS_LAMBDA_FUNCTION_NAME = previousFunctionName;
    }
  }
});
