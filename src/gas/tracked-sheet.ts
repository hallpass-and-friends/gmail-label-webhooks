import { trackedRows, type ITrackedThread } from "../core";
import { sheetNames } from "./sheet-names";

const dateFormat = "yyyy-mm-dd hh:mm:ss";
const dateHeaders: readonly string[] = ["Tracking since", "Newest delivered"];

export interface ITrackedLoad {
  threads: ITrackedThread[];
  // Sheet rows that could not be read as tracked threads; reported, never silently dropped.
  invalidRows: number[];
}

// Reads the whole tab in one call; rows that aren't valid tracked threads are listed by row number.
export function readTracked(): ITrackedLoad {
  const sheet = getTrackedSheet();
  const lastRow = sheet.getLastRow();
  if (lastRow < 2) {
    return { threads: [], invalidRows: [] };
  }

  const values = sheet.getRange(2, 1, lastRow - 1, trackedRows.headers().length).getValues();
  const threads: ITrackedThread[] = [];
  const invalidRows: number[] = [];

  values.forEach((row, offset) => {
    const thread = trackedRows.fromRow(row);
    if (thread) {
      threads.push(thread);
    } else if (row.some((cell) => cell !== "")) {
      invalidRows.push(offset + 2);
    }
  });

  return { threads, invalidRows };
}

// Rewrites every row in one call. The run holds the script lock, so nothing else writes meanwhile.
export function writeTracked(threads: readonly ITrackedThread[]): void {
  const sheet = getTrackedSheet();
  const width = trackedRows.headers().length;
  const existingRows = Math.max(sheet.getLastRow() - 1, 0);

  if (threads.length > 0) {
    sheet.getRange(2, 1, threads.length, width).setValues(threads.map((thread) => trackedRows.toRow(thread)));
  }
  if (existingRows > threads.length) {
    sheet.getRange(2 + threads.length, 1, existingRows - threads.length, width).clearContent();
  }
}

// Writes the header row and date formats; safe to run again.
export function ensureTrackedHeader(): void {
  const sheet = getTrackedSheet();
  const headers = trackedRows.headers();

  sheet.getRange(1, 1, 1, headers.length).setValues([headers]).setFontWeight("bold");
  sheet.setFrozenRows(1);

  const dataRows = Math.max(sheet.getMaxRows() - 1, 1);
  headers.forEach((header, position) => {
    if (dateHeaders.includes(header)) {
      sheet.getRange(2, position + 1, dataRows, 1).setNumberFormat(dateFormat);
    }
  });
}

function getTrackedSheet(): GoogleAppsScript.Spreadsheet.Sheet {
  const spreadsheet = SpreadsheetApp.getActive();
  return spreadsheet.getSheetByName(sheetNames.tracked) ?? spreadsheet.insertSheet(sheetNames.tracked);
}