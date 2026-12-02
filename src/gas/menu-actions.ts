import { formatRuleReport, parseRules } from "../core";
import { ensureRulesHeader, readRuleValues } from "./rules-sheet";
import { sheetNames } from "./sheet-names";

const toastTitle = "Gmail Label Rules";

export function setUpSheet(): void {
  ensureRulesHeader();
  SpreadsheetApp.getActive().toast(`${sheetNames.rules} tab is ready.`, toastTitle);
}

export function validateRules(): void {
  const values = readRuleValues();
  const report =
    values === null
      ? `There is no "${sheetNames.rules}" tab. Choose Webhook Rules → Set up sheet first.`
      : formatRuleReport(parseRules(values));

  const ui = SpreadsheetApp.getUi();
  ui.alert("Rule check", report, ui.ButtonSet.OK);
}
