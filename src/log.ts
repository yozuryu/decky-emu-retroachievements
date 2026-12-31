import { callable } from "@decky/api";

const logWarning = callable<[message: string], void>("log_warning");

/** Writes to the browser console and to the plugin's log file, which users can attach to a bug report. */
export function reportProblem(message: string, error?: unknown): void {
  console.warn(`[Emu RetroAchievements] ${message}`, ...(error ? [error] : []));
  logWarning(error ? `${message} (${error})` : message).catch(() => {});
}
