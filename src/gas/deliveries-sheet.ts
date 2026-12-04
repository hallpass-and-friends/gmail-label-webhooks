import { deliveryRows, type IDelivery } from "../core";
import { sheetNames } from "./sheet-names";

const dateFormat = "yyyy-mm-dd hh:mm:ss";
const dateHeaders: readonly string[] = ["Next attempt", "Created", "Updated"];

export interface IDeliveryLoad {
  deliveries: IDelivery[];
  // Sheet rows that could not be read as deliveries; reported, never silently dropped.
  invalidRows: number[];
}

// Reads the whole tab in one call; rows that aren't valid deliveries are listed by row number.
export function readDeliveries(): IDeliveryLoad {
  const sheet = getDeliveriesSheet();
  const lastRow = sheet.getLastRow();
  if (lastRow < 2) {
    return { deliveries: [], invalidRows: [] };
  }

  const values = sheet.getRange(2, 1, lastRow - 1, deliveryRows.headers().length).getValues();
  const deliveries: IDelivery[] = [];
  const invalidRows: number[] = [];

  values.forEach((row, offset) => {
    const delivery = deliveryRows.fromRow(row);
    if (delivery) {
      deliveries.push(delivery);
    } else if (row.some((cell) => cell !== "")) {
      invalidRows.push(offset + 2);
    }
  });

  return { deliveries, invalidRows };
}

// Rewrites every delivery row in one call. The run holds the script lock, so nothing else writes meanwhile.
export function writeDeliveries(deliveries: readonly IDelivery[]): void {
  const sheet = getDeliveriesSheet();
  const width = deliveryRows.headers().length;
  const existingRows = Math.max(sheet.getLastRow() - 1, 0);

  if (deliveries.length > 0) {
    sheet.getRange(2, 1, deliveries.length, width).setValues(deliveries.map((delivery) => deliveryRows.toRow(delivery)));
  }
  if (existingRows > deliveries.length) {
    sheet.getRange(2 + deliveries.length, 1, existingRows - deliveries.length, width).clearContent();
  }
}

// Writes the header row and date formats; safe to run again.
export function ensureDeliveriesHeader(): void {
  const sheet = getDeliveriesSheet();
  const headers = deliveryRows.headers();

  sheet.getRange(1, 1, 1, headers.length).setValues([headers]).setFontWeight("bold");
  sheet.setFrozenRows(1);

  const dataRows = Math.max(sheet.getMaxRows() - 1, 1);
  headers.forEach((header, position) => {
    if (dateHeaders.includes(header)) {
      sheet.getRange(2, position + 1, dataRows, 1).setNumberFormat(dateFormat);
    }
  });
}

function getDeliveriesSheet(): GoogleAppsScript.Spreadsheet.Sheet {
  const spreadsheet = SpreadsheetApp.getActive();
  return spreadsheet.getSheetByName(sheetNames.deliveries) ?? spreadsheet.insertSheet(sheetNames.deliveries);
}
