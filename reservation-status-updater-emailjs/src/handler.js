"use strict";

const service = require("./reservation.service");

function parseRecord(record) {
  if (!record || typeof record.body !== "string") {
    throw new Error("Registro SQS inválido: falta body");
  }

  let payload = JSON.parse(record.body);
  if (payload && typeof payload === "object" && "Message" in payload) {
    payload = typeof payload.Message === "string"
      ? JSON.parse(payload.Message)
      : payload.Message;
  }

  if (!payload || typeof payload !== "object") {
    throw new Error("Mensaje SNS/SQS inválido");
  }

  return { type: payload.type, body: payload.body };
}

async function handler(event) {
  const records = event?.Records ?? [];
  if (!Array.isArray(records)) {
    throw new Error("El evento SQS debe incluir un arreglo Records");
  }

  const updated = [];
  for (const record of records) {
    const { type, body } = parseRecord(record);
    if (type !== service.MESSAGE_TYPE) {
      throw new Error(`Tipo de mensaje no soportado: ${type}`);
    }
    updated.push(await service.changeStatus(body));
  }

  return { statusCode: 200, body: JSON.stringify(updated) };
}

module.exports = { handler, parseRecord };
