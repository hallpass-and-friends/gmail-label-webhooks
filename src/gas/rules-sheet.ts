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

// Writes the header row and column validation; safe to run again, it never touches rule values.
export function ensureRulesHeader(): void {
  const spreadsheet = SpreadsheetApp.getActive();
  const sheet = spreadsheet.getSheetByName(sheetNames.rules) ?? spreadsheet.insertSheet(sheetNames.rules);
  const headers: string[] = Object.values(ruleColumns);

  sheet.getRange(1, 1, 1, headers.length).setValues([headers]).setFontWeight("bold");
  sheet.setFrozenRows(1);

  const validations = buildColumnValidations();
  const dataRows = Math.max(sheet.getMaxRows() - 1, 1);
  headers.forEach((header, position) => {
    const validation = validations.get(header);
    if (validation) {
      sheet.getRange(2, position + 1, dataRows, 1).setDataValidation(validation);
    }
  });
}

// Checkboxes only for true on/off columns. Has attachment and Include body are dropdowns because
// a blank cell has to keep meaning "either" / "snippet", and an unchecked box would read as FALSE.
function buildColumnValidations(): Map<string, GoogleAppsScript.Spreadsheet.DataValidation> {
  const checkbox = SpreadsheetApp.newDataValidation().requireCheckbox().setAllowInvalid(false).build();
  return new Map([
    [ruleColumns.enabled, checkbox],
    [ruleColumns.markRead, checkbox],
    [ruleColumns.hasAttachment, dropdown(attachmentChoices)],
    [ruleColumns.includeBody, dropdown([...bodyInclusions])],
  ]);
}

function dropdown(choices: string[]): GoogleAppsScript.Spreadsheet.DataValidation {
  return SpreadsheetApp.newDataValidation().requireValueInList(choices, true).setAllowInvalid(false).build();
}