import { ruleColumns, type IMessageSnapshot, type IRule, type RuleColumnKey } from "../../src/core";

type RuleRow = Partial<Record<RuleColumnKey, unknown>>;

const headerRow: string[] = Object.values(ruleColumns);
const columnKeys = Object.keys(ruleColumns) as RuleColumnKey[];

export const factories = {
  headerRow,
  ruleRow,
  sheet,
  rule,
  message,
} as const;

function ruleRow(overrides: RuleRow = {}): unknown[] {
  const defaults: RuleRow = {
    id: "work-order-to-jobs",
    enabled: true,
    label: "Work Order",
    webhookUrl: "https://jobs.example.com/hooks/email",
    secretName: "JOBS_SECRET",
  };
  const values = { ...defaults, ...overrides };
  return columnKeys.map((key) => values[key] ?? "");
}

function sheet(...rows: RuleRow[]): unknown[][] {
  return [headerRow, ...rows.map((row) => ruleRow(row))];
}

function rule(overrides: Partial<IRule> = {}): IRule {
  return {
    id: "work-order-to-jobs",
    enabled: true,
    label: "Work Order",
    fromContains: null,
    subjectPattern: null,
    bodyContains: null,
    hasAttachment: null,
    withinHours: null,
    webhookUrl: "https://jobs.example.com/hooks/email",
    secretName: "JOBS_SECRET",
    headers: {},
    includeBody: "snippet",
    afterSuccessLabel: null,
    markRead: false,
    includeOurReplies: false, //ADDED
    archive: false,
    trackThread: false,
    rowNumber: 2,
    ...overrides,
  };
}

function message(overrides: Partial<IMessageSnapshot> = {}): IMessageSnapshot {
  return {
    id: "18c2f4a9b7e1d203",
    threadId: "18c2f4a9b7e1d203",
    from: "Dana Ruiz <dana@example.com>",
    to: ["office@tidewater.example"],
    cc: [],
    subject: "Repair request: leaking water heater",
    date: new Date("2026-12-01T17:38:51Z"),
    labels: ["Work Order"],
    plainBody: "Hi, our water heater started leaking this morning. Address: 12 Bay St.",
    attachments: [],
    direction: "incoming", //ADDED
    ...overrides,
  };
}
