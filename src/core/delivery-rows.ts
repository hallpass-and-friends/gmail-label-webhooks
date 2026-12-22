import { deliveryColumns, type DeliveryColumnKey } from "./delivery-columns";
import type { DeliveryEvent, DeliveryStatus, IDelivery } from "./delivery-state";
import { asPlainText } from "./sheet-text";

// The Deliveries tab is written only by the script, so columns are fixed in deliveryColumns order.
export const deliveryRows = {
  headers,
  toRow,
  fromRow,
} as const;

const keys = Object.keys(deliveryColumns) as DeliveryColumnKey[];
const statuses: readonly string[] = ["pending", "sent", "dead"] satisfies DeliveryStatus[];
const events: readonly string[] = ["message", "untrack"] satisfies DeliveryEvent[];

function headers(): string[] {
  return keys.map((key) => deliveryColumns[key]);
}

// Dates stay Date objects so the Sheet shows them as dates; null becomes an empty cell.
// Last error can hold a receiver's response text, so it is written as plain text.
function toRow(delivery: IDelivery): unknown[] {
  return keys.map((key) => {
    const value = delivery[key];
    if (key === "lastError" && typeof value === "string") {
      return asPlainText(value);
    }
    return value ?? "";
  });
}

// Null for a row that isn't a valid delivery (hand-edited or blank); the caller decides what to do with it.
function fromRow(row: readonly unknown[]): IDelivery | null {
  const read = (key: DeliveryColumnKey): unknown => row[keys.indexOf(key)];

  const deliveryId = text(read("deliveryId"));
  const ruleId = text(read("ruleId"));
  const messageId = text(read("messageId"));
  const status = text(read("status"));
  const attempts = read("attempts");
  const createdAt = toDate(read("createdAt"));
  const updatedAt = toDate(read("updatedAt"));
  // Rows written before the Event column existed are all message deliveries.
  const event = text(read("event")) || "message";

  if (!deliveryId || !ruleId || !messageId || !isStatus(status) || typeof attempts !== "number" || !createdAt || !updatedAt || !isEvent(event)) {
    return null;
  }

  const lastStatusCode = read("lastStatusCode");
  return {
    deliveryId,
    ruleId,
    messageId,
    status,
    attempts,
    nextAttemptAt: toDate(read("nextAttemptAt")),
    lastStatusCode: typeof lastStatusCode === "number" ? lastStatusCode : null,
    lastError: text(read("lastError")) || null,
    createdAt,
    updatedAt,
    event,
  };
}

function isStatus(value: string): value is DeliveryStatus {
  return statuses.includes(value);
}

function isEvent(value: string): value is DeliveryEvent {
  return events.includes(value);
}

function text(value: unknown): string {
  return value === null || value === undefined ? "" : String(value).trim();
}

function toDate(value: unknown): Date | null {
  if (value instanceof Date) {
    return Number.isNaN(value.getTime()) ? null : value;
  }
  if (typeof value === "string" && value.trim() !== "") {
    const parsed = new Date(value);
    return Number.isNaN(parsed.getTime()) ? null : parsed;
  }
  return null;
}
