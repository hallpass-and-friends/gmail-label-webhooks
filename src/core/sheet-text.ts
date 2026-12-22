// Text that came from outside (receiver error bodies, email subjects) must never be read by Sheets as a formula.
// A leading apostrophe makes Sheets store the cell as plain text; it is not shown or returned by getValues.
const formulaStart = /^[=+\-@]/;

export function asPlainText(value: string): string {
  return formulaStart.test(value) ? `'${value}` : value;
}

// A cell that shows a label and opens a link. Inside a formula string a double quote is written twice.
export function hyperlinkFormula(url: string, label: string): string {
  return `=HYPERLINK("${url}", "${label.replace(/"/g, '""')}")`;
}