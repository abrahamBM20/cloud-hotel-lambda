"use strict";

const { DynamoDBClient, PutItemCommand } = require("@aws-sdk/client-dynamodb");

const client = new DynamoDBClient({ region: process.env.AWS_REGION || "us-east-1" });
const privateFields = new Set(["guestEmail", "guestName", "guestId", "requestedBy", "changedBy", "notes"]);

function sanitizeEvent(event) {
  const body = Object.fromEntries(
    Object.entries(event.body).filter(([field]) => !privateFields.has(field)),
  );
  return { ...event, body };
}

async function handler(input) {
  const event = input && input.event ? input.event : input;
  const source = input && input.source ? input.source : {};
  if (!event || !event.eventId || !event.type || !event.body
      || typeof event.body !== "object" || Array.isArray(event.body)) {
    throw new Error("Audit event must contain eventId, type, and body");
  }
  const tableName = process.env.AUDIT_TABLE_NAME;
  if (!tableName) {
    throw new Error("AUDIT_TABLE_NAME is required");
  }
  const safeEvent = sanitizeEvent(event);

  try {
    await client.send(new PutItemCommand({
      TableName: tableName,
      Item: {
        eventId: { S: String(event.eventId) },
        eventType: { S: String(event.type) },
        occurredAt: { S: String(event.occurredAt || "") },
        receivedAt: { S: new Date().toISOString() },
        payload: { S: JSON.stringify(safeEvent) },
        sourceTopic: { S: String(source.topic || "") },
        sourcePartition: { N: String(source.partition ?? 0) },
        sourceOffset: { N: String(source.offset ?? 0) },
        consumerGroup: { S: String(source.groupId || "") },
      },
      ConditionExpression: "attribute_not_exists(eventId)",
    }));
    return { eventId: event.eventId, recorded: true };
  } catch (error) {
    if (error.name === "ConditionalCheckFailedException") {
      return { eventId: event.eventId, recorded: false, duplicate: true };
    }
    throw error;
  }
}

module.exports = { handler, sanitizeEvent };
