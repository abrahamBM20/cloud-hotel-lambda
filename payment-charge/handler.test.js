"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const { handler } = require("./index");

test("payment charge rejects real payment data and invalid events before DB access", async () => {
  await assert.rejects(handler({ event: { type: "payment.charge.completed", body: {} } }),
    /Expected payment.requested/);
  await assert.rejects(handler({
    event: {
      type: "payment.requested",
      body: { paymentId: "p1", reservationId: "r1", amount: 10, currency: "USD", mode: "REAL" },
    },
  }), /invalid payment details/);
});
