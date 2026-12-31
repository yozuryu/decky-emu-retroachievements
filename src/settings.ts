// What the player chose to see. The backend keeps it.
import { useSyncExternalStore } from "react";
import { getSettings, type Settings, saveSettings } from "./backend";
import { reportProblem } from "./log";

let settings: Settings = { missable: true, story: true };
const listeners = new Set<() => void>();

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};

function apply(next: Settings) {
  settings = next;
  for (const listener of listeners) listener();
}

export const useSettings = () => useSyncExternalStore(subscribe, () => settings);

export const loadSettings = () =>
  getSettings().then(apply, (error) => reportProblem("Could not load the settings.", error));

/** Shows the change at once, also on an open game page. */
export function changeSettings(change: Partial<Settings>) {
  apply({ ...settings, ...change });
  return saveSettings(settings).catch((error) => reportProblem("Could not save the settings.", error));
}
