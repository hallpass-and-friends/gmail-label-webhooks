import { formatRetryResult, formatRuleReport, formatRunSummary, parseRules, propertyReferences, type IMissingProperties } from "../core";
import { ensureDeliveriesHeader } from "./deliveries-sheet";
import { ensureLogHeader } from "./log-sheet";
import { reviveDeadDeliveries } from "./retry-deliveries";
import { buildSelectedRuleTest } from "./rule-test";
import { ensureRulesHeader, readRuleValues } from "./rules-sheet";
import { getSecret } from "./script-secrets";
import { runDeliveries } from "./run-deliveries";
import { isScheduleOn, turnScheduleOff, turnScheduleOn } from "./triggers";
import { sheetNames } from "./sheet-names";
import { ensureTrackedHeader } from "./tracked-sheet";

const toastTitle = "Gmail Label Rules";

export function setUpSheet(): void {
  ensureRulesHeader();
  ensureDeliveriesHeader();
  ensureLogHeader();
  ensureTrackedHeader();
  SpreadsheetApp.getActive().toast(
    `${sheetNames.rules}, ${sheetNames.deliveries}, ${sheetNames.log} and ${sheetNames.tracked} tabs are ready.`,
    toastTitle,
  );
}

export function validateRules(): void {
  const values = readRuleValues();
  let report: string;
  if (values === null) {
    report = `There is no "${sheetNames.rules}" tab. Choose Webhook Rules → Set up sheet first.`;
  } else {
    const ruleSet = parseRules(values);
    // Property names are checked here, in Apps Script, because only it can read Script properties.
    const missing: IMissingProperties[] = ruleSet.rules
      .map((rule) => ({
        rowNumber: rule.rowNumber,
        ruleId: rule.id,
        names: propertyReferences.usedBy(rule).filter((name) => getSecret(name) === null),
      }))
      .filter((entry) => entry.names.length > 0);
    report = formatRuleReport(ruleSet, missing);
  }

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
