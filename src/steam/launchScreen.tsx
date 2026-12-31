// Lets Steam show its launch screen for non-Steam games too. docs/NOTES.md records how this was found.
import { routerHook } from "@decky/api";
import { findVar } from "@decky/ui";
import { useSyncExternalStore } from "react";
import type { ReportProblem } from "./gamePage";
import { findShortcut } from "./shortcut";

/** Which apps are being launched. Steam's launch screen looks here for the app whose page is open. */
interface LaunchStore {
  GetActiveLaunches(): unknown;
  AddActiveLaunch(app: string, actionId: number): void;
  RemoveActiveLaunch(app: string): void;
}

const STYLE = "EmuRetroAchievementsLaunchScreen";
// Nothing else sets this variable. What follows is the way from there to the logo, or to the name if there is no logo.
const LOGO = `div[style*="--controls-overview-height"] > div:first-child > div:nth-child(2)`;
const BIGGER_LOGO = `
${LOGO} { height: 32vh; }
${LOGO} > img { max-width: 48vw; }
${LOGO} > div { max-width: 75vw; font-size: 60px; line-height: 1.1; }
`;

const isLaunchStore = (value: Partial<LaunchStore> | null | undefined): value is LaunchStore =>
  typeof value === "object" &&
  typeof value?.GetActiveLaunches === "function" &&
  typeof value.AddActiveLaunch === "function" &&
  typeof value.RemoveActiveLaunch === "function";

/** Returns a function that undoes it. */
export function connectLaunchScreen(isWanted: () => boolean, report: ReportProblem): () => void {
  const store: LaunchStore | undefined = findVar(isLaunchStore);
  if (!store) {
    report("Could not find Steam's launches, so non-Steam games have no launch screen.");
    return () => {};
  }

  /** The non-Steam games that are being launched, by the number of the launch. */
  const launches = new Map<number, string>();
  const listeners = new Set<() => void>();
  let isShortcutsTurn = false;

  function setShortcutsTurn(value: boolean) {
    isShortcutsTurn = value;
    for (const listener of listeners) listener();
  }

  // Steam files a launch under the long id of the game, but its launch screen looks for the short one of the app. They
  // are only the same for Steam games.
  const started = SteamClient.Apps.RegisterForGameActionStart((actionId: number, gameId: string, action: string) => {
    if (action !== "LaunchApp") return;
    try {
      const shortcut = isWanted() ? findShortcut(gameId) : undefined;
      // Until the next launch, as the launch screen is still there for a moment when this one ends.
      setShortcutsTurn(shortcut !== undefined);
      if (!shortcut) return;
      const app = String(shortcut);
      launches.set(actionId, app);
      store.AddActiveLaunch(app, actionId);
    } catch (error) {
      report("Could not show the launch screen.", error);
    }
  });

  function finish(actionId: number) {
    const app = launches.get(actionId);
    if (!app) return;
    launches.delete(actionId);
    store?.RemoveActiveLaunch(app);
  }
  const ended = SteamClient.Apps.RegisterForGameActionEnd(finish);

  const subscribe = (listener: () => void) => {
    listeners.add(listener);
    return () => listeners.delete(listener);
  };
  routerHook.addGlobalComponent(STYLE, () =>
    useSyncExternalStore(subscribe, () => isShortcutsTurn) ? <style>{BIGGER_LOGO}</style> : null,
  );

  return () => {
    started.unregister();
    ended.unregister();
    for (const actionId of [...launches.keys()]) finish(actionId);
    routerHook.removeGlobalComponent(STYLE);
  };
}
