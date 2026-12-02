import type { IMessageSnapshot } from "./message-types";
import type { IRule } from "./rule-types";

const hourInMs = 60 * 60 * 1000;

export function matchesRule(message: IMessageSnapshot, rule: IRule, now: Date): boolean {
  const label = rule.label.toLowerCase();
  const hasAttachments = message.attachments.length > 0;

  if (!message.labels.some((candidate) => candidate.toLowerCase() === label)) {
    return false;
  }
  if (rule.fromContains !== null && !includesIgnoringCase(message.from, rule.fromContains)) {
    return false;
  }
  if (rule.subjectPattern !== null && !rule.subjectPattern.test(message.subject)) {
    return false;
  }
  if (rule.bodyContains !== null && !includesIgnoringCase(message.plainBody, rule.bodyContains)) {
    return false;
  }
  if (rule.hasAttachment !== null && rule.hasAttachment !== message.attachments.length > 0) {
    return false;
  }
  if (rule.hasAttachment !== null && rule.hasAttachment !== hasAttachments) {
    return false;
  }
  if (rule.withinHours !== null && now.getTime() - message.date.getTime() > rule.withinHours * hourInMs) {
    return false;
  }
  return true;
}

export function matchRules(message: IMessageSnapshot, rules: readonly IRule[], now: Date): IRule[] {
  return rules.filter((rule) => rule.enabled && matchesRule(message, rule, now));
}

function includesIgnoringCase(haystack: string, needle: string): boolean {
  return haystack.toLowerCase().includes(needle.toLowerCase());
}
