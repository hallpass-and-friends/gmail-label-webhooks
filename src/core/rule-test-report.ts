import type { DeliveryStatus } from "./delivery-state";
import type { IRule } from "./rule-types";

export interface IRuleTestMessage {
  subject: string;
  from: string;
  date: Date;
  reasons: string[];
  // Status of this rule's delivery for the message, if one exists already.
  deliveryStatus: DeliveryStatus | null;
}

export interface IRuleTestInput {
  rule: IRule;
  labelFound: boolean;
  // Script properties the rule needs (secret, header references) that aren't set.
  missingProperties: string[];
  messages: IRuleTestMessage[];
}

const maxListed = 5;

// The dry run's report: what this rule would do with the newest messages under its label. Nothing is sent.
export function formatRuleTest({ rule, labelFound, missingProperties, messages }: IRuleTestInput): string {
  const lines = [`Rule "${rule.id}" (row ${rule.rowNumber}, ${rule.enabled ? "enabled" : "disabled"}) → ${rule.webhookUrl}`];

  if (!labelFound) {
    return [...lines, "", `No Gmail label is named "${rule.label}". Create it, or fix the Label column.`].join("\n");
  }
  if (missingProperties.length > 0) {
    const subject = missingProperties.length === 1 ? `property ${missingProperties[0]} is` : `properties ${missingProperties.join(", ")} are`;
    lines.push(`Warning: script ${subject} not set, so real deliveries would fail.`);
  }
  if (!rule.enabled) {
    lines.push("Note: the rule is disabled; tick Enabled for it to send.");
  }
  if (messages.length === 0) {
    return [...lines, "", `No incoming messages are labeled "${rule.label}" yet.`].join("\n");
  }

  const matching = messages.filter((message) => message.reasons.length === 0);
  const missing = messages.filter((message) => message.reasons.length > 0);
  lines.push("", `${matching.length} of the newest ${messages.length} labeled message(s) match.`);

  if (matching.length > 0) {
    lines.push("", "Matches:");
    for (const message of matching.slice(0, maxListed)) {
      lines.push(`• ${describe(message)} — ${matchOutcome(message.deliveryStatus)}`);
    }
  }
  if (missing.length > 0) {
    lines.push("", "Not matching:");
    for (const message of missing.slice(0, maxListed)) {
      lines.push(`• ${describe(message)} — ${message.reasons.join("; ")}`);
    }
  }
  return lines.join("\n");
}

function describe(message: IRuleTestMessage): string {
  return `${message.date.toISOString().slice(0, 10)} "${message.subject}" from ${message.from}`;
}

function matchOutcome(status: DeliveryStatus | null): string {
  if (status === "sent") {
    return "already delivered";
  }
  if (status === "pending") {
    return "delivery pending";
  }
  if (status === "dead") {
    return "delivery failed earlier (Retry failed deliveries)";
  }
  return "would be sent on the next run (if within 48 hours)";
}
