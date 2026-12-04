import { formatRetryResult, formatRuleReport, formatRunSummary, parseRules } from "../core";
import { ensureDeliveriesHeader } from "./deliveries-sheet";
import { ensureLogHeader } from "./log-sheet";
import { reviveDeadDeliveries } from "./retry-deliveries";
import { buildSelectedRuleTest } from "./rule-test";
import { ensureRulesHeader, readRuleValues } from "./rules-sheet";
import { runDeliveries } from "./run-deliveries";
import { isScheduleOn, turnScheduleOff, turnScheduleOn } from "./triggers";
import { sheetNames } from "./sheet-names";

const toastTitle = "Gmail Label Rules";

export function setUpSheet(): void {
  ensureRulesHeader();
  ensureDeliveriesHeader();
  ensureLogHeader();
  SpreadsheetApp.getActive().toast(`${sheetNames.rules}, ${sheetNames.deliveries} and ${sheetNames.log} tabs are ready.`, toastTitle);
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

export function runNow(): void {
  SpreadsheetApp.getActive().toast(formatRunSummary(runDeliveries()), toastTitle, 10);
}

export function testSelectedRule(): void {
  const ui = SpreadsheetApp.getUi();
  ui.alert("Test selected rule (nothing is sent)", buildSelectedRuleTest(), ui.ButtonSet.OK);
}

// Re-queues dead deliveries (after a rule or secret was fixed), then runs at once so they go out now.
export function retryFailed(): void {
  const spreadsheet = SpreadsheetApp.getActive();
  const result = reviveDeadDeliveries();
  if (result === null) {
    spreadsheet.toast("A run is in progress; try again in a minute.", toastTitle);
    return;
  }
  const summary = result.revived > 0 ? ` ${formatRunSummary(runDeliveries())}` : "";
  spreadsheet.toast(`${formatRetryResult(result)}${summary}`, toastTitle, 10);
}

// Called by the 5-minute trigger: no UI is available, so the summary goes to the execution log.
export function runScheduled(): void {
  console.log(formatRunSummary(runDeliveries()));
}

export function scheduleOn(): void {
  turnScheduleOn();
  SpreadsheetApp.getActive().toast("Automatic runs are on (every 5 minutes).", toastTitle);
}

export function scheduleOff(): void {
  turnScheduleOff();
  SpreadsheetApp.getActive().toast("Automatic runs are off.", toastTitle);
}

export function scheduleStatus(): void {
  const message = isScheduleOn() ? "Automatic runs are on (every 5 minutes)." : "Automatic runs are off.";
  SpreadsheetApp.getActive().toast(message, toastTitle);
}
