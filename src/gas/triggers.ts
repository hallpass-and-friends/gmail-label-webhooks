// The scheduled run calls this function name; keep it in sync with the global assignment in main.ts.
export const scheduledHandlerName = "runScheduled";

const intervalMinutes = 5;

export function isScheduleOn(): boolean {
  return ScriptApp.getProjectTriggers().some((trigger) => trigger.getHandlerFunction() === scheduledHandlerName);
}

// Idempotent: never creates a second trigger, which would run deliveries twice as often.
export function turnScheduleOn(): void {
  if (!isScheduleOn()) {
    ScriptApp.newTrigger(scheduledHandlerName).timeBased().everyMinutes(intervalMinutes).create();
  }
}

export function turnScheduleOff(): void {
  for (const trigger of ScriptApp.getProjectTriggers()) {
    if (trigger.getHandlerFunction() === scheduledHandlerName) {
      ScriptApp.deleteTrigger(trigger);
    }
  }
}
