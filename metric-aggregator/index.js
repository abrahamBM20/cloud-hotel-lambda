"use strict";

const { DynamoDBClient } = require("@aws-sdk/client-dynamodb");
const {
  DynamoDBDocumentClient,
  GetCommand,
  PutCommand,
  TransactWriteCommand,
} = require("@aws-sdk/lib-dynamodb");

const client = DynamoDBDocumentClient.from(new DynamoDBClient({
  region: process.env.AWS_REGION || "us-east-1",
}));

const TIME_ZONE = "America/Santiago";
const METRICS_BY_STATUS = {
  CANCELADA: "cancellations",
  CHECKED_IN: "checkIns",
  CHECKED_OUT: "checkOuts",
};

function unwrapEvent(input) {
  return input && input.event ? input.event : input;
}

function dateKey(value, fallback = new Date()) {
  const date = value ? new Date(value) : fallback;
  if (Number.isNaN(date.getTime())) {
    throw new Error(`Invalid event timestamp: ${value}`);
  }
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: TIME_ZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date);
  const values = Object.fromEntries(parts.map(({ type, value: part }) => [type, part]));
  return `${values.year}-${values.month}-${values.day}`;
}

function activityFor(event, now = Date.now()) {
  const body = event.body;
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    throw new Error("Event body must be an object");
  }

  const reservationId = body.reservationId;
  const newStatus = String(body.newStatus || "").trim().toUpperCase();
  let activityId;
  let occurredAt = event.occurredAt;
  let type = event.type;
  let state = "CONFIRMED";
  let status;
  let ttl;

  if (event.type === "reservation.requested") {
    if (!reservationId) throw new Error("reservation.requested is missing reservationId");
    occurredAt = body.requestedAt || occurredAt;
    activityId = `reservation:${reservationId}:created`;
    state = "PENDING";
    status = "PENDIENTE";
    ttl = Math.floor(now / 1000) + 5;
  } else if (event.type === "reservation.status-changed") {
    if (!reservationId || !newStatus) {
      throw new Error("reservation.status-changed is missing reservationId or newStatus");
    }
    occurredAt = body.changedAt || occurredAt;
    activityId = `reservation:${reservationId}:status:${newStatus}:${occurredAt}`;
    state = "PENDING";
    status = newStatus;
    ttl = Math.floor(now / 1000) + 5;
  } else if (event.type === "reservation.created") {
    if (!reservationId) throw new Error("reservation.created is missing reservationId");
    occurredAt = body.requestedAt || occurredAt;
    activityId = `reservation:${reservationId}:created`;
    status = body.status || "PENDIENTE";
  } else if (event.type === "reservation.status-applied") {
    if (!reservationId || !newStatus) {
      throw new Error("reservation.status-applied is missing reservationId or newStatus");
    }
    occurredAt = body.changedAt || occurredAt;
    activityId = `reservation:${reservationId}:status:${newStatus}:${occurredAt}`;
    status = newStatus;
    type = "reservation.status-applied";
  } else if (event.type === "payment.confirmed") {
    if (!body.paymentId) throw new Error("payment.confirmed is missing paymentId");
    activityId = `payment:${body.paymentId}:confirmed`;
  } else {
    return null;
  }

  if (!occurredAt || Number.isNaN(new Date(occurredAt).getTime())) {
    throw new Error(`${event.type} is missing a valid occurredAt timestamp`);
  }

  return {
    activityId,
    item: {
      pk: "ACTIVITY#HOTEL",
      sk: `${new Date(occurredAt).toISOString()}#${encodeURIComponent(activityId)}`,
      activityId,
      type,
      state,
      occurredAt: new Date(occurredAt).toISOString(),
      ...(reservationId ? { reservationId } : {}),
      ...(status ? { status } : {}),
      ...(body.paymentId ? { paymentId: body.paymentId } : {}),
      ...(ttl !== undefined ? { ttl } : {}),
    },
  };
}

function metricFor(event) {
  if (event.type === "reservation.created") return "reservationsCreated";
  if (event.type === "payment.confirmed") return "paymentsConfirmed";
  if (event.type === "reservation.status-applied") {
    const newStatus = String(event.body.newStatus || "").trim().toUpperCase();
    const previousStatus = String(event.body.previousStatus || "").trim().toUpperCase();
    if (previousStatus && previousStatus === newStatus) return null;
    return METRICS_BY_STATUS[newStatus] || null;
  }
  return null;
}

function createHandler({ documentClient = client, tableName = process.env.KPI_TABLE_NAME, now = Date.now }) {
  return async function handler(input) {
    if (!tableName) throw new Error("KPI_TABLE_NAME is required");

    const event = unwrapEvent(input);
    if (!event || typeof event.eventId !== "string" || typeof event.type !== "string") {
      throw new Error("Event must contain eventId and type");
    }
    const activity = activityFor(event, now());
    if (!activity) return { ignored: true, type: event.type };

    if (activity.item.state === "PENDING") {
      try {
        await documentClient.send(new PutCommand({
          TableName: tableName,
          Item: activity.item,
          ConditionExpression: "attribute_not_exists(pk) OR #state <> :confirmed",
          ExpressionAttributeNames: { "#state": "state" },
          ExpressionAttributeValues: { ":confirmed": "CONFIRMED" },
        }));
        return { recorded: true, state: "PENDING", activityId: activity.activityId };
      } catch (error) {
        if (error.name === "ConditionalCheckFailedException") {
          return { recorded: false, reason: "already-confirmed", activityId: activity.activityId };
        }
        throw error;
      }
    }

    const metric = metricFor(event);
    if (!metric) {
      return { ignored: true, type: event.type, activityId: activity.activityId };
    }

    const eventDate = dateKey(event.occurredAt, new Date(now()));
    const marker = {
      pk: `EVENT#${event.eventId}`,
      sk: "PROCESSED",
      ttl: Math.floor(now() / 1000) + 90 * 24 * 60 * 60,
    };

    try {
      await documentClient.send(new TransactWriteCommand({
        TransactItems: [
          {
            Put: {
              TableName: tableName,
              Item: marker,
              ConditionExpression: "attribute_not_exists(pk)",
            },
          },
          {
            Update: {
              TableName: tableName,
              Key: { pk: `METRICS#${eventDate}`, sk: "DAILY" },
              UpdateExpression: "ADD #metric :one",
              ExpressionAttributeNames: { "#metric": metric },
              ExpressionAttributeValues: { ":one": 1 },
            },
          },
          {
            Put: {
              TableName: tableName,
              Item: activity.item,
            },
          },
        ],
      }));
      return { recorded: true, state: "CONFIRMED", metric, activityId: activity.activityId };
    } catch (error) {
      if (error.name === "TransactionCanceledException") {
        const existing = await documentClient.send(new GetCommand({
          TableName: tableName,
          Key: { pk: marker.pk, sk: marker.sk },
          ConsistentRead: true,
        }));
        if (existing.Item) {
          return { recorded: false, reason: "duplicate-event", eventId: event.eventId };
        }
      }
      throw error;
    }
  };
}

exports.handler = createHandler({});
exports.activityFor = activityFor;
exports.createHandler = createHandler;
exports.dateKey = dateKey;
exports.metricFor = metricFor;
