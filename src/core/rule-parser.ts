import { cellValue } from "./cell-value";
import { propertyReferences } from "./property-references";
import { ruleColumns, type RuleColumnKey } from "./rule-columns";
import { bodyInclusions, type BodyInclusion, type IRule, type IRuleError, type IRuleSet } from "./rule-types";
import { reservedHeaderNames } from "./webhook-request";

type ColumnIndex = Record<RuleColumnKey, number>;

type ColumnLookup =
  | { kind: "ok"; index: ColumnIndex }
  | { kind: "invalid"; messages: string[] };

type RowResult =
  | { kind: "rule"; rule: IRule }
  | { kind: "error"; error: IRuleError }
  | { kind: "blank" };

const ruleIdPattern = /^[a-z0-9][a-z0-9-]*$/;
const secretNamePattern = /^[A-Z][A-Z0-9_]*$/;
const webhookUrlPattern = /^https:\/\/[^\s/]+\.[^\s]+$/;
// The characters HTTP allows in a header name (RFC 9110 "token").
const headerNamePattern = /^[!#$%&'*+.^_`|~0-9A-Za-z-]+$/;

export function parseRules(values: unknown[][]): IRuleSet {
  const [headerRow, ...dataRows] = values;
  if (!headerRow) {
    return { rules: [], errors: [{ rowNumber: 1, ruleId: null, messages: ["The Rules tab is empty."] }] };
  }

  const columns = indexColumns(headerRow);
  if (columns.kind === "invalid") {
    return { rules: [], errors: [{ rowNumber: 1, ruleId: null, messages: columns.messages }] };
  }

  const rules: IRule[] = [];
  const errors: IRuleError[] = [];
  const seenIds = new Set<string>();

  dataRows.forEach((row, offset) => {
    // Row 1 is the header, so data starts on sheet row 2.
    const result = parseRow(row, columns.index, offset + 2);
    if (result.kind === "blank") {
      return;
    }
    if (result.kind === "error") {
      errors.push(result.error);
      return;
    }
    if (seenIds.has(result.rule.id)) {
      errors.push({
        rowNumber: result.rule.rowNumber,
        ruleId: result.rule.id,
        messages: [`Rule ID "${result.rule.id}" is used on an earlier row.`],
      });
      return;
    }
    seenIds.add(result.rule.id);
    rules.push(result.rule);
  });

  return { rules, errors };
}

// Unknown extra columns (e.g. Notes) are allowed; a missing or repeated rule column is reported, never guessed.
function indexColumns(headerRow: unknown[]): ColumnLookup {
  const positionsByHeader = new Map<string, number[]>();
  headerRow.forEach((cell, position) => {
    const header = cellValue.text(cell).toLowerCase();
    if (header !== "") {
      positionsByHeader.set(header, [...(positionsByHeader.get(header) ?? []), position]);
    }
  });

  const index: Partial<ColumnIndex> = {};
  const messages: string[] = [];
  for (const [key, header] of Object.entries(ruleColumns) as [RuleColumnKey, string][]) {
    const positions = positionsByHeader.get(header.toLowerCase()) ?? [];
    if (positions.length === 0) {
      messages.push(`Missing column "${header}".`);
    } else if (positions.length > 1) {
      messages.push(`Column "${header}" appears more than once (columns ${positions.map(columnLetter).join(" and ")}).`);
    } else {
      index[key] = positions[0];
    }
  }

  return messages.length > 0 ? { kind: "invalid", messages } : { kind: "ok", index: index as ColumnIndex };
}

// 0 → A, 25 → Z, 26 → AA, as the Sheet labels columns.
function columnLetter(position: number): string {
  let letters = "";
  for (let n = position + 1; n > 0; n = Math.floor((n - 1) / 26)) {
    letters = String.fromCharCode(65 + ((n - 1) % 26)) + letters;
  }
  return letters;
}

function parseRow(row: unknown[], index: ColumnIndex, rowNumber: number): RowResult {
  if (isEmptyRow(row)) {
    return { kind: "blank" };
  }

  const read = (key: RuleColumnKey): unknown => row[index[key]];
  const messages: string[] = [];

  const id = cellValue.text(read("id"));
  if (!ruleIdPattern.test(id)) {
    messages.push("Rule ID must use lowercase letters, numbers and dashes (e.g. work-order-to-jobs).");
  }

  const label = cellValue.text(read("label"));
  if (label === "") {
    messages.push("Label is required.");
  }

  const subjectPattern = parseSubjectPattern(cellValue.optionalText(read("subjectPattern")), messages);

  const webhookUrl = cellValue.text(read("webhookUrl"));
  if (!webhookUrlPattern.test(webhookUrl)) {
    messages.push("Webhook URL must be a full https:// address, e.g. https://jobs.example.com/hooks/email.");
  }

  const secretName = cellValue.text(read("secretName"));
  if (!secretNamePattern.test(secretName)) {
    messages.push("Secret name must be uppercase letters, numbers and underscores (e.g. JOBS_SECRET).");
  }

  const headers = parseHeaders(cellValue.optionalText(read("headers")), messages);

  const includeBody = readBodyInclusion(read("includeBody"), messages);

  const enabled = readBoolean(read("enabled"), "Enabled", messages) ?? false;
  const hasAttachment = readBoolean(read("hasAttachment"), "Has attachment", messages);
  const markRead = readBoolean(read("markRead"), "Mark read", messages) ?? false;
  const includeOurReplies = readBoolean(read("includeOurReplies"), "Include our replies", messages) ?? false;
  const archive = readBoolean(read("archive"), "Archive", messages) ?? false;
  const trackThread = readBoolean(read("trackThread"), "Track thread", messages) ?? false;
  const withinHours = readPositiveNumber(read("withinHours"), "Within hours", messages);
  const fromContains = cellValue.optionalText(read("fromContains"));
  const bodyContains = cellValue.optionalText(read("bodyContains"));

  if (trackThread) {
    checkTrackingRule({ includeBody, fromContains, subjectPattern, bodyContains, hasAttachment, withinHours }, messages);
  }

  if (messages.length > 0) {
    return { kind: "error", error: { rowNumber, ruleId: id || null, messages } };
  }

  return {
    kind: "rule",
    rule: {
      id,
      enabled,
      label,
      fromContains,
      subjectPattern,
      bodyContains,      
      hasAttachment,
      withinHours,
      webhookUrl,
      secretName,
      headers,
      includeBody,
      afterSuccessLabel: cellValue.optionalText(read("afterSuccessLabel")),
      markRead,
      includeOurReplies,
      archive,
      trackThread,
      rowNumber,
    },
  };
}

// A tracked thread is captured whole, so conditions that pick out single messages would leave gaps in its
// timeline; and the timeline is built from what each message said, so it needs the full text.
function checkTrackingRule(
  rule: Pick<IRule, "includeBody" | "fromContains" | "subjectPattern" | "bodyContains" | "hasAttachment" | "withinHours">,
  messages: string[],
): void {
  if (rule.includeBody !== "text") {
    messages.push('Track thread needs Include body set to "text", so the timeline can show what each message said.');
  }

  const conditions: [string, boolean][] = [
    [ruleColumns.fromContains, rule.fromContains !== null],
    [ruleColumns.subjectPattern, rule.subjectPattern !== null],
    [ruleColumns.bodyContains, rule.bodyContains !== null],
    [ruleColumns.hasAttachment, rule.hasAttachment !== null],
    [ruleColumns.withinHours, rule.withinHours !== null],
  ];
  const used = conditions.filter(([, isSet]) => isSet).map(([name]) => name);
  if (used.length > 0) {
    messages.push(`Track thread follows the whole conversation, so ${used.join(", ")} can't be used on this rule.`);
  }
}

// Set up sheet puts checkboxes down the whole tab, and an unchecked box reads as FALSE,
// so a row with no text and no ticked box is an empty row, not an unfinished rule.
function isEmptyRow(row: unknown[]): boolean {
  return row.every((cell) => cell === false || cellValue.isBlank(cell));
}

// Blank means "snippet"; an unknown value is reported, and the placeholder returned is never used.
function readBodyInclusion(value: unknown, messages: string[]): BodyInclusion {
  const text = cellValue.text(value).toLowerCase() || "snippet";
  if (isBodyInclusion(text)) {
    return text;
  }
  messages.push('Include body must be "none", "snippet" or "text".');
  return "snippet";
}

function isBodyInclusion(value: string): value is BodyInclusion {
  return (bodyInclusions as readonly string[]).includes(value);
}

function parseSubjectPattern(source: string | null, messages: string[]): RegExp | null {
  if (source === null) {
    return null;
  }
  try {
    // Case-insensitive so the office manager doesn't have to think about capitalization.
    return new RegExp(source, "i");
  } catch {
    messages.push(`Subject regex "${source}" is not a valid regular expression.`);
    return null;
  }
}

function parseHeaders(source: string | null, messages: string[]): Record<string, string> {
  if (source === null) {
    return {};
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(source);
  } catch {
    parsed = undefined;
  }
  if (!isStringRecord(parsed)) {
    messages.push('Headers must be a JSON object of text values, e.g. {"X-Source":"gmail"}.');
    return {};
  }

  // Each problem here would otherwise only show up when a delivery is sent.
  for (const [name, value] of Object.entries(parsed)) {
    if (!headerNamePattern.test(name)) {
      messages.push(`Header name "${name}" isn't allowed; use letters, numbers and dashes (e.g. X-Source).`);
    } else if (reservedHeaderNames.includes(name.toLowerCase())) {
      messages.push(`Header "${name}" is set by the script itself; remove it from Headers.`);
    }
    if (/[\r\n]/.test(value)) {
      messages.push(`Header "${name}" can't contain a line break.`);
    }
    for (const invalid of propertyReferences.invalidIn(value)) {
      messages.push(`Header "${name}" refers to {{${invalid}}}; property names use uppercase letters, numbers and underscores, e.g. {{CRM_API_KEY}}.`);
    }
  }
  return parsed;
}

function isStringRecord(value: unknown): value is Record<string, string> {
  return (
    typeof value === "object" &&
    value !== null &&
    !Array.isArray(value) &&
    Object.values(value).every((entry) => typeof entry === "string")
  );
}

function readBoolean(value: unknown, header: string, messages: string[]): boolean | null {
  const result = cellValue.optionalBoolean(value);
  if (result === "invalid") {
    messages.push(`${header} must be a checkbox, TRUE or FALSE.`);
    return null;
  }
  return result;
}

function readPositiveNumber(value: unknown, header: string, messages: string[]): number | null {
  const result = cellValue.optionalNumber(value);
  if (result === "invalid" || (result !== null && result <= 0)) {
    messages.push(`${header} must be a positive number.`);
    return null;
  }
  return result;
}
