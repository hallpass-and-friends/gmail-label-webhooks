import { menuHandlers, onOpen } from "./gas";

declare const global: Record<string, unknown>;

// Each line becomes a top-level function Apps Script can call (see build.mjs / esbuild-gas-plugin).
global.onOpen = onOpen;
global.validateRules = menuHandlers.validateRules;
global.setUpSheet = menuHandlers.setUpSheet;
