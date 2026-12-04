import { menuHandlers, onOpen } from "./gas";

declare const global: Record<string, unknown>;

// Each line becomes a top-level function Apps Script can call (see build.mjs / esbuild-gas-plugin).
global.onOpen = onOpen;
global.runNow = menuHandlers.runNow;
global.retryFailed = menuHandlers.retryFailed;
global.runScheduled = menuHandlers.runScheduled;
global.validateRules = menuHandlers.validateRules;
global.testSelectedRule = menuHandlers.testSelectedRule;
global.scheduleOn = menuHandlers.scheduleOn;
global.scheduleOff = menuHandlers.scheduleOff;
global.scheduleStatus = menuHandlers.scheduleStatus;
global.setUpSheet = menuHandlers.setUpSheet;
