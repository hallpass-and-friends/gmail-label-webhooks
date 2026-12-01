import { buildGreeting } from "./core/greeting";

declare const global: Record<string, unknown>;

function onOpen(): void {
  SpreadsheetApp.getUi()
    .createMenu("Webhook Rules")
    .addItem("Say hello", "hello")
    .addToUi();
}

function hello(): void {
  const message = buildGreeting(Session.getActiveUser().getEmail());
  console.log(message);
  SpreadsheetApp.getActive().toast(message, "Gmail Label Rules");
}

global.onOpen = onOpen;
global.hello = hello;