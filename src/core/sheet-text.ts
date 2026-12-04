// Text that came from outside (receiver error bodies, email subjects) must never be read by Sheets as a formula.
// A leading apostrophe makes Sheets store the cell as plain text; it is not shown or returned by getValues.
const formulaStart = /^[=+\-@]/;

export function asPlainText(value: string): string {
  return formulaStart.test(value) ? `'${value}` : value;
}
