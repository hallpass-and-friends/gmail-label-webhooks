import {
  retryFailed,
  runNow,
  runScheduled,
  scheduleOff,
  scheduleOn,
  scheduleStatus,
  setUpSheet,
  testSelectedRule,
  validateRules,
} from "./menu-actions";
import { scheduledHandlerName } from "./triggers";

// Menu items and triggers call handlers by name; keying them here lets the compiler check every name.
export const menuHandlers = {
  runNow,
  retryFailed,
  runScheduled,
  validateRules,
  testSelectedRule,
  scheduleOn,
  scheduleOff,
  scheduleStatus,
  setUpSheet,
} as const;

type MenuHandlerName = keyof typeof menuHandlers;

// The 5-minute trigger calls its handler by name too; this fails to compile if that name drifts.
scheduledHandlerName satisfies MenuHandlerName;

export function onOpen(): void {
  const ui = SpreadsheetApp.getUi();
  const menu = ui.createMenu("Webhook Rules");
  addMenuItem(menu, "Run now", "runNow");
  addMenuItem(menu, "Retry failed deliveries", "retryFailed");
  addMenuItem(menu, "Check rules", "validateRules");
  addMenuItem(menu, "Test selected rule", "testSelectedRule");
  menu.addSeparator();
  const schedule = ui.createMenu("Automatic runs");
  addMenuItem(schedule, "Turn on (every 5 minutes)", "scheduleOn");
  addMenuItem(schedule, "Turn off", "scheduleOff");
  addMenuItem(schedule, "Status", "scheduleStatus");
  menu.addSubMenu(schedule);
  menu.addSeparator();
  addMenuItem(menu, "Set up sheet", "setUpSheet");
  menu.addToUi();
}

function addMenuItem(menu: GoogleAppsScript.Base.Menu, caption: string, handler: MenuHandlerName): void {
  menu.addItem(caption, handler);
}
