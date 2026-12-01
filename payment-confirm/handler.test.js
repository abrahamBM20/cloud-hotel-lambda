"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const { handler } = require("./index");

test("payment confirmation rejects uncharged or real-payment events before DB access", async () => {
  await assert.rejects(handler({ event: { type: "payment.requested", body: {} } }),
    /Expected payment.charge.completed/);
  await assert.rejects(handler({
    event: {
      type: "payment.charge.completed",
      body: { paymentId: "p1", status: "CHARGED", mode: "REAL" },
    },
  }), /requires a completed simulated charge/);
});
