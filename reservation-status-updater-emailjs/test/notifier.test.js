"use strict";

const assert = require("node:assert/strict");
const test = require("node:test");
const { sendNotice } = require("../src/notifier");

function restoreEnv(name, value) {
  if (value === undefined) {
    delete process.env[name];
  } else {
    process.env[name] = value;
  }
}

test("sends the EmailJS template with the expected destination and message", async () => {
  const previous = {
    mode: process.env.NOTIFY_MODE,
    service: process.env.EMAILJS_SERVICE_ID,
    template: process.env.EMAILJS_TEMPLATE_ID,
    publicKey: process.env.EMAILJS_PUBLIC_KEY,
    privateKey: process.env.EMAILJS_PRIVATE_KEY,
    fetch: global.fetch,
  };
  let request;

  process.env.NOTIFY_MODE = "emailjs";
  process.env.EMAILJS_SERVICE_ID = "service-test";
  process.env.EMAILJS_TEMPLATE_ID = "template-test";
  process.env.EMAILJS_PUBLIC_KEY = "public-test";
  process.env.EMAILJS_PRIVATE_KEY = "private-test";
  global.fetch = async (url, options) => {
    request = { url, body: JSON.parse(options.body) };
    return { ok: true, status: 200, text: async () => "OK" };
  };

  try {
    const result = await sendNotice("Reserva cancelada", "guest@example.test");
    assert.deepEqual(result, { delivered: true });
    assert.equal(request.body.service_id, "service-test");
    assert.equal(request.body.template_id, "template-test");
    assert.equal(request.body.accessToken, "private-test");
    assert.equal(request.body.template_params.to_email, "guest@example.test");
    assert.equal(request.body.template_params.message, "Reserva cancelada");
  } finally {
    restoreEnv("NOTIFY_MODE", previous.mode);
    restoreEnv("EMAILJS_SERVICE_ID", previous.service);
    restoreEnv("EMAILJS_TEMPLATE_ID", previous.template);
    restoreEnv("EMAILJS_PUBLIC_KEY", previous.publicKey);
    restoreEnv("EMAILJS_PRIVATE_KEY", previous.privateKey);
    global.fetch = previous.fetch;
  }
});

test("fails when EmailJS rejects the request", async () => {
  const previous = {
    mode: process.env.NOTIFY_MODE,
    service: process.env.EMAILJS_SERVICE_ID,
    template: process.env.EMAILJS_TEMPLATE_ID,
    publicKey: process.env.EMAILJS_PUBLIC_KEY,
    fetch: global.fetch,
  };

  process.env.NOTIFY_MODE = "emailjs";
  process.env.EMAILJS_SERVICE_ID = "service-test";
  process.env.EMAILJS_TEMPLATE_ID = "template-test";
  process.env.EMAILJS_PUBLIC_KEY = "public-test";
  global.fetch = async () => ({
    ok: false,
    status: 400,
    text: async () => "invalid template",
  });

  try {
    await assert.rejects(
      () => sendNotice("Reserva cancelada", "guest@example.test"),
      /EmailJS rechazó el envío \(400\)/,
    );
  } finally {
    restoreEnv("NOTIFY_MODE", previous.mode);
    restoreEnv("EMAILJS_SERVICE_ID", previous.service);
    restoreEnv("EMAILJS_TEMPLATE_ID", previous.template);
    restoreEnv("EMAILJS_PUBLIC_KEY", previous.publicKey);
    global.fetch = previous.fetch;
  }
});
