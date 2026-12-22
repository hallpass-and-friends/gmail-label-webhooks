import type { IRule } from "./rule-types";

// Every rule field is filled from a column of the same name, except those set by the parser itself.
export type RuleColumnKey = Exclude<keyof IRule, "rowNumber">;

// Header text the office manager sees; the parser finds columns by header, so their order can change.
export const ruleColumns = {
  id: "Rule ID",
  enabled: "Enabled",
  label: "Label",
  fromContains: "From contains",
  subjectPattern: "Subject regex",
  bodyContains: "Body contains",
  hasAttachment: "Has attachment",
  withinHours: "Within hours",
  webhookUrl: "Webhook URL",
  secretName: "Secret name",
  headers: "Headers (JSON)",
  includeBody: "Include body",
  afterSuccessLabel: "After success",
  markRead: "Mark read",
  // New columns go last, so Set up sheet can add them to an existing tab without moving any data.
  includeOurReplies: "Include our replies",
  archive: "Archive",
  trackThread: "Track thread",
} as const satisfies Record<RuleColumnKey, string>;
