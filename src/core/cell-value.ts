// Sheet cells arrive as string, number, boolean or Date; these normalize them for the parser.
export const cellValue = {
  text,
  optionalText,
  isBlank,
  optionalBoolean,
  optionalNumber,
  optionalDate,
} as const;

function text(value: unknown): string {
  if (value === null || value === undefined) {
    return "";
  }
  return String(value).trim();
}

function optionalText(value: unknown): string | null {
  const result = text(value);
  return result === "" ? null : result;
}

function isBlank(value: unknown): boolean {
  return text(value) === "";
}

function optionalBoolean(value: unknown): boolean | null | "invalid" {
  if (typeof value === "boolean") {
    return value;
  }
  const normalized = text(value).toLowerCase();
  // "Any" is the dropdown choice for "no preference", the same as a blank cell.
  if (normalized === "" || normalized === "any") {
    return null;
  }
  if (normalized === "true" || normalized === "yes") {
    return true;
  }
  if (normalized === "false" || normalized === "no") {
    return false;
  }
  return "invalid";
}

function optionalNumber(value: unknown): number | null | "invalid" {
  if (isBlank(value)) {
    return null;
  }
  const result = typeof value === "number" ? value : Number(text(value));
  return Number.isFinite(result) ? result : "invalid";
}

// Sheets returns a date cell as a Date; a typed or pasted date may arrive as text.
function optionalDate(value: unknown): Date | null {
  if (value instanceof Date) {
    return Number.isNaN(value.getTime()) ? null : value;
  }
  if (typeof value === "string" && value.trim() !== "") {
    const parsed = new Date(value);
    return Number.isNaN(parsed.getTime()) ? null : parsed;
  }
  return null;
}