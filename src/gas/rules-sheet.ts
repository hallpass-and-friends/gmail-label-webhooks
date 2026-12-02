import { ruleColumns } from "../core";
import { sheetNames } from "./sheet-names";

// Has attachment is a dropdown, not a checkbox: an unchecked box reads as FALSE, which would leave no way to say "either".
const checkboxHeaders: readonly string[] = [ruleColumns.enabled, ruleColumns.markRead];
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

// Writes the header row and checkbox columns; safe to run again, it never touches rule rows.
export function ensureRulesHeader(): void {
  const spreadsheet = SpreadsheetApp.getActive();
  const sheet = spreadsheet.getSheetByName(sheetNames.rules) ?? spreadsheet.insertSheet(sheetNames.rules);
  const headers: string[] = Object.values(ruleColumns);

  sheet.getRange(1, 1, 1, headers.length).setValues([headers]).setFontWeight("bold");
  sheet.setFrozenRows(1);

  const checkbox = SpreadsheetApp.newDataValidation().requireCheckbox().setAllowInvalid(false).build();
  const attachmentList = SpreadsheetApp.newDataValidation()
    .requireValueInList(attachmentChoices, true)
    .setAllowInvalid(false)
    .build();
  const dataRows = Math.max(sheet.getMaxRows() - 1, 1);
  headers.forEach((header, position) => {
    const column = sheet.getRange(2, position + 1, dataRows, 1);
    if (checkboxHeaders.includes(header)) {
      column.setDataValidation(checkbox);
    } else if (header === ruleColumns.hasAttachment) {
      column.setDataValidation(attachmentList);
    }
  });
}
