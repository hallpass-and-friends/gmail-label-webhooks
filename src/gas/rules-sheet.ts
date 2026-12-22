import { bodyInclusions, ruleColumns } from "../core";
import { sheetNames } from "./sheet-names";

const attachmentChoices = ["Any", "Yes", "No"];

// Null means there is no Rules tab; reading never creates one.
export function readRuleValues(): unknown[][] | null {
  const sheet = SpreadsheetApp.getActive().getSheetByName(sheetNames.rules);
  if (sheet === null) {
    return null;
  }
  if (sheet.getLastRow() === 0) {
    return [];
  }
  return sheet.getDataRange().getValues();
}

// Adds any missing rule columns after the existing ones and (re)applies validation; safe to run again.
// Existing headers are never rewritten, so columns the office manager rearranged keep their data.
export function ensureRulesHeader(): void {
  const spreadsheet = SpreadsheetApp.getActive();
  const sheet = spreadsheet.getSheetByName(sheetNames.rules) ?? spreadsheet.insertSheet(sheetNames.rules);
  const lastColumn = sheet.getLastColumn();
  const existing = lastColumn === 0 ? [] : sheet.getRange(1, 1, 1, lastColumn).getValues()[0].map((cell) => String(cell).trim());
  const existingLower = existing.map((header) => header.toLowerCase());
  const missing = Object.values(ruleColumns).filter((header) => !existingLower.includes(header.toLowerCase()));

  if (missing.length > 0) {
    sheet.getRange(1, existing.length + 1, 1, missing.length).setValues([missing]);
  }
  const headers = [...existing, ...missing];
  sheet.getRange(1, 1, 1, headers.length).setFontWeight("bold");
  sheet.setFrozenRows(1);

  const validations = buildColumnValidations();
  const dataRows = Math.max(sheet.getMaxRows() - 1, 1);
  headers.forEach((header, position) => {
    const validation = validations.get(header.toLowerCase());
    if (validation) {
      sheet.getRange(2, position + 1, dataRows, 1).setDataValidation(validation);
    }
  });
}

// Checkboxes only for true on/off columns. Has attachment and Include body are dropdowns because
// a blank cell has to keep meaning "either" / "snippet", and an unchecked box would read as FALSE.
// Keyed by lowercase header, the same way the parser matches headers.
function buildColumnValidations(): Map<string, GoogleAppsScript.Spreadsheet.DataValidation> {
  const checkbox = SpreadsheetApp.newDataValidation().requireCheckbox().setAllowInvalid(false).build();
  const entries: [string, GoogleAppsScript.Spreadsheet.DataValidation][] = [
    [ruleColumns.enabled, checkbox],
    [ruleColumns.markRead, checkbox],
    [ruleColumns.includeOurReplies, checkbox],
    [ruleColumns.archive, checkbox],
    [ruleColumns.trackThread, checkbox],
    [ruleColumns.hasAttachment, dropdown(attachmentChoices)],
    [ruleColumns.includeBody, dropdown([...bodyInclusions])],
  ];
  return new Map(entries.map(([header, validation]) => [header.toLowerCase(), validation]));
}

function dropdown(choices: string[]): GoogleAppsScript.Spreadsheet.DataValidation {
  return SpreadsheetApp.newDataValidation().requireValueInList(choices, true).setAllowInvalid(false).build();
}
