import { useSyncExternalStore } from "react";

let version = 0;
const listeners = new Set<() => void>();

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};

/** Tells an open game page that the player signed in or out. */
export function accountChanged() {
  version += 1;
  for (const listener of listeners) listener();
}

/** A number that changes when the account does. */
export const useAccountVersion = () => useSyncExternalStore(subscribe, () => version);
