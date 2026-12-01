"use strict";

const assert = require("node:assert/strict");
const test = require("node:test");
const { handler, parseRecord } = require("../src/handler");

const payload = {
  type: "reservation.status-changed",
  body: { reservationId: "res-123", newStatus: "CANCELADA" },
};

test("parses raw SNS delivery from SQS", () => {
  assert.deepEqual(parseRecord({ body: JSON.stringify(payload) }), payload);
});

test("parses SNS envelope delivery from SQS", () => {
  const record = {
    body: JSON.stringify({
      Type: "Notification",
      Message: JSON.stringify(payload),
    }),
  };
  assert.deepEqual(parseRecord(record), payload);
});

test("accepts an empty SQS batch without touching the database", async () => {
  assert.deepEqual(await handler({ Records: [] }), {
    statusCode: 200,
    body: "[]",
  });
});

test("rejects a message of an unexpected type", async () => {
  const record = {
    body: JSON.stringify({ type: "reservation.requested", body: {} }),
  };
  await assert.rejects(() => handler({ Records: [record] }), /Tipo de mensaje no soportado/);
});
