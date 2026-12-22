import type { IDelivery } from "./delivery-state";

// Header text for the Deliveries tab, in column order; every IDelivery field has exactly one column.
export const deliveryColumns = {
  deliveryId: "Delivery ID",
  ruleId: "Rule ID",
  messageId: "Message ID",
  status: "Status",
  attempts: "Attempts",
  nextAttemptAt: "Next attempt",
  lastStatusCode: "Last status",
  lastError: "Last error",
  createdAt: "Created",
  updatedAt: "Updated",
  event: "Event",
} as const satisfies Record<keyof IDelivery, string>;

export type DeliveryColumnKey = keyof typeof deliveryColumns;
