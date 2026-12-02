import { setUpSheet, validateRules } from "./menu-actions";

// Menu items call handlers by name; keying them here lets the compiler check every name.
export const menuHandlers = {
  validateRules,
  setUpSheet,
} as const;

type MenuHandlerName = keyof typeof menuHandlers;

export function onOpen(): void {
  const menu = SpreadsheetApp.getUi().createMenu("Webhook Rules");
  addMenuItem(menu, "Check rules", "validateRules");
  menu.addSeparator();
  addMenuItem(menu, "Set up sheet", "setUpSheet");
  menu.addToUi();
}

function addMenuItem(menu: GoogleAppsScript.Base.Menu, caption: string, handler: MenuHandlerName): void {
  menu.addItem(caption, handler);
}
