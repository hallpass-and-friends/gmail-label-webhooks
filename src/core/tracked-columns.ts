import type { ITrackedThread } from "./tracked-thread";

// Header text for the Tracked tab, in column order; every ITrackedThread field has exactly one column.
export const trackedColumns = {
  threadId: "Thread ID",
  ruleId: "Rule ID",
  subject: "Conversation",
  trackingSince: "Tracking since",
  newestDelivered: "Newest delivered",
} as const satisfies Record<keyof ITrackedThread, string>;

export type TrackedColumnKey = keyof typeof trackedColumns;