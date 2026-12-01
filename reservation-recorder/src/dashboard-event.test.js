"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const { makeDashboardEvent } = require("./reservation.service");

test("reservation confirmation uses a stable event ID and excludes guest data", () => {
  const event = makeDashboardEvent({
    reservationId: "r1",
    guestName: "Guest Name",
    guestEmail: "guest@example.com",
    requestedAt: "2026-06-01T10:00:00.000Z",
    roomNumber: "101",
  }, {
    status: "PENDIENTE",
    room_number: "101",
    guest_email: "guest@example.com",
  }, "2026-06-01T10:00:01.000Z");

  assert.equal(event.eventId, "r1:created");
  assert.equal(event.type, "reservation.created");
  assert.equal(event.body.reservationId, "r1");
  assert.equal(event.body.requestedAt, "2026-06-01T10:00:00.000Z");
  assert.equal("guestName" in event.body, false);
  assert.equal("guestEmail" in event.body, false);
});
