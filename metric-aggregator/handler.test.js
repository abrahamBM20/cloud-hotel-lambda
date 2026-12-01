"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const { PutCommand, TransactWriteCommand } = require("@aws-sdk/lib-dynamodb");
const { activityFor, createHandler, dateKey, metricFor } = require("./index");

test("pending reservation activity expires five seconds after ingestion", () => {
  const activity = activityFor({
    type: "reservation.requested",
    occurredAt: "2026-06-01T10:00:00.000Z",
    body: { reservationId: "r1", requestedAt: "2026-06-01T10:00:00.000Z" },
  }, 1_780_000_000_000);

  assert.equal(activity.item.state, "PENDING");
  assert.equal(activity.item.ttl, 1_780_000_005);
  assert.equal(activity.item.reservationId, "r1");
  assert.equal("guestEmail" in activity.item, false);
});

test("request and confirmation use the same activity key", () => {
  const occurredAt = "2026-06-01T10:00:00.000Z";
  const pending = activityFor({
    type: "reservation.status-changed",
    occurredAt,
    body: { reservationId: "r1", newStatus: "CANCELADA", changedAt: occurredAt },
  });
  const confirmed = activityFor({
    type: "reservation.status-applied",
    occurredAt,
    body: { reservationId: "r1", newStatus: "CANCELADA", changedAt: occurredAt },
  });

  assert.equal(pending.item.sk, confirmed.item.sk);
  assert.equal(pending.item.state, "PENDING");
  assert.equal(confirmed.item.state, "CONFIRMED");
  assert.equal(metricFor({
    type: "reservation.status-applied",
    body: { previousStatus: "CONFIRMADA", newStatus: "CANCELADA" },
  }), "cancellations");
  assert.equal(metricFor({
    type: "reservation.status-applied",
    body: { previousStatus: "CANCELADA", newStatus: "CANCELADA" },
  }), null);
});

test("payment activity omits absent optional DynamoDB attributes", () => {
  const activity = activityFor({
    type: "payment.confirmed",
    occurredAt: "2026-06-01T10:00:00.000Z",
    body: { paymentId: "p1" },
  });

  assert.equal(activity.item.paymentId, "p1");
  assert.equal("reservationId" in activity.item, false);
  assert.equal("status" in activity.item, false);
});

test("daily metrics use the hotel time zone", () => {
  assert.equal(dateKey("2026-06-01T03:30:00.000Z"), "2026-05-31");
});

test("handler stores pending activities and atomically counts confirmed events", async () => {
  const commands = [];
  const documentClient = {
    async send(command) {
      commands.push(command);
      return {};
    },
  };
  const handler = createHandler({
    documentClient,
    tableName: "hotel-kpi-dashboard",
    now: () => 1_780_000_000_000,
  });

  await handler({
    eventId: "request-1",
    type: "reservation.requested",
    occurredAt: "2026-06-01T10:00:00.000Z",
    body: { reservationId: "r1", requestedAt: "2026-06-01T10:00:00.000Z" },
  });
  await handler({
    eventId: "created-1",
    type: "reservation.created",
    occurredAt: "2026-06-01T10:00:01.000Z",
    body: { reservationId: "r1", requestedAt: "2026-06-01T10:00:00.000Z" },
  });

  assert.ok(commands[0] instanceof PutCommand);
  assert.match(commands[0].input.ConditionExpression, /#state <> :confirmed/);
  assert.equal(commands[0].input.ExpressionAttributeValues[":confirmed"], "CONFIRMED");
  assert.ok(commands[1] instanceof TransactWriteCommand);
  assert.equal(commands[1].input.TransactItems.length, 3);
  assert.equal(commands[1].input.TransactItems[1].Update.ExpressionAttributeNames["#metric"], "reservationsCreated");
});

test("replayed confirmation does not increment a metric twice", async () => {
  const documentClient = {
    async send(command) {
      if (command instanceof TransactWriteCommand) {
        const error = new Error("transaction cancelled");
        error.name = "TransactionCanceledException";
        throw error;
      }
      return { Item: { pk: "EVENT#created-1", sk: "PROCESSED" } };
    },
  };
  const handler = createHandler({
    documentClient,
    tableName: "hotel-kpi-dashboard",
  });

  const result = await handler({
    eventId: "created-1",
    type: "reservation.created",
    occurredAt: "2026-06-01T10:00:00.000Z",
    body: { reservationId: "r1", requestedAt: "2026-06-01T10:00:00.000Z" },
  });

  assert.equal(result.recorded, false);
  assert.equal(result.reason, "duplicate-event");
});
