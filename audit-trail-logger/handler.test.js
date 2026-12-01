"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const { handler, sanitizeEvent } = require("./index");

test("audit payload excludes guest identifying fields", () => {
  const safe = sanitizeEvent({
    eventId: "e1",
    type: "reservation.requested",
    body: { reservationId: "r1", guestEmail: "guest@example.com", guestName: "Guest", notes: "private" },
  });
  assert.deepEqual(safe.body, { reservationId: "r1" });
});

test("audit logger validates the event and configured table before writing", async () => {
  delete process.env.AUDIT_TABLE_NAME;
  const validEvent = { eventId: "e1", type: "reservation.requested", body: {} };
  await assert.rejects(handler({ event: validEvent }), /AUDIT_TABLE_NAME is required/);
  process.env.AUDIT_TABLE_NAME = "hotel-event-audit";
  await assert.rejects(handler({ event: {} }),
    /Audit event must contain/);
  delete process.env.AUDIT_TABLE_NAME;
});
