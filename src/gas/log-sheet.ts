import { logEntries, logHeaders, retention, type ILogEntry } from "../core";
import { sheetNames } from "./sheet-names";

const timeFormat = "yyyy-mm-dd hh:mm:ss";

// Appends all of a run's entries in one call; the Log is kept in time order, oldest first.
export function appendLogEntries(entries: readonly ILogEntry[]): void {
  if (entries.length === 0) {
    return;
  }
  const sheet = getLogSheet();
  const rows = entries.map((entry) => logEntries.toRow(entry));
  sheet.getRange(sheet.getLastRow() + 1, 1, rows.length, logHeaders.length).setValues(rows);
}

// Deletes the block of expired rows at the top in one call; returns how many were removed.
export function pruneLog(now: Date): number {
  const sheet = getLogSheet();
  const dataRows = sheet.getLastRow() - 1;
  if (dataRows < 1) {
    return 0;
  }
  const times = sheet.getRange(2, 1, dataRows, 1).getValues().map((row) => row[0]);
  const expired = retention.countExpiredLogRows(times, now);
  if (expired > 0) {
    sheet.deleteRows(2, expired);
  }
  return expired;
}

export function ensureLogHeader(): void {
  const sheet = getLogSheet();
  sheet.getRange(1, 1, 1, logHeaders.length).setValues([[...logHeaders]]).setFontWeight("bold");
  sheet.setFrozenRows(1);
  sheet.getRange(2, 1, Math.max(sheet.getMaxRows() - 1, 1), 1).setNumberFormat(timeFormat);
}

function getLogSheet(): GoogleAppsScript.Spreadsheet.Sheet {
  const spreadsheet = SpreadsheetApp.getActive();
  return spreadsheet.getSheetByName(sheetNames.log) ?? spreadsheet.insertSheet(sheetNames.log);
}
