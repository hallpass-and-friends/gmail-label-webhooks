import type { IMessageSnapshot } from "./message-types";
import type { IRule } from "./rule-types";

const hourInMs = 60 * 60 * 1000;

// Every condition the message fails, in plain words; empty means it matches.
// The run only needs yes/no, but "Test selected rule" shows these to explain a miss.
export function explainMismatch(message: IMessageSnapshot, rule: IRule, now: Date): string[] {
  const reasons: string[] = [];
  const label = rule.label.toLowerCase();
  const hasAttachments = message.attachments.length > 0;

  if (!message.labels.some((candidate) => candidate.toLowerCase() === label)) {
    reasons.push(`not labeled "${rule.label}"`);
  }
  // (updated) A tracked conversation includes the office's replies, so Track thread rules always take them.
  if (message.direction === "outgoing" && !rule.includeOurReplies && !rule.trackThread) {
    reasons.push("sent from this mailbox (Include our replies is off)");
  }
  if (rule.fromContains !== null && !includesIgnoringCase(message.from, rule.fromContains)) {
    reasons.push(`sender doesn't contain "${rule.fromContains}"`);
  }
  if (rule.subjectPattern !== null && !rule.subjectPattern.test(message.subject)) {
    reasons.push(`subject doesn't match ${rule.subjectPattern.source}`);
  }
  if (rule.bodyContains !== null && !includesIgnoringCase(message.plainBody, rule.bodyContains)) {
    reasons.push(`body doesn't contain "${rule.bodyContains}"`);
  }
  if (rule.hasAttachment !== null && rule.hasAttachment !== hasAttachments) {
    reasons.push(rule.hasAttachment ? "has no attachment" : "has an attachment");
  }
  if (rule.withinHours !== null && now.getTime() - message.date.getTime() > rule.withinHours * hourInMs) {
    reasons.push(`older than ${rule.withinHours} hour(s)`);
  }
  
  return reasons;
}

export function matchesRule(message: IMessageSnapshot, rule: IRule, now: Date): boolean {
  return explainMismatch(message, rule, now).length === 0;
}

export function matchRules(message: IMessageSnapshot, rules: readonly IRule[], now: Date): IRule[] {
  return rules.filter((rule) => rule.enabled && matchesRule(message, rule, now));
}

function includesIgnoringCase(haystack: string, needle: string): boolean {
  return haystack.toLowerCase().includes(needle.toLowerCase());
}
