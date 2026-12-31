// Gives the tabs their data. Each tab is mounted again whenever the player opens it, so the last answers are remembered
// and shown at once while newer ones are on their way.
import { useEffect, useReducer, useState } from "react";
import { useAccountVersion } from "./account";
import { type Details, type GameStatus, identify, loadDetails, type RaGame, savedDetails } from "./backend";
import { reportProblem } from "./log";
import { getLaunchCommand, isOnAnotherDevice, onGameClosed } from "./steam/shortcut";

/** Flicking past a game should not ask RetroAchievements for anything. */
const SETTLE_MS = 400;

export type PanelStatus = GameStatus | { state: "checking" | "failed" | "elsewhere" };

const remembered = new Map<string, unknown>();

/** Like useState, but for a value that outlives the component. `key` says what the value is about. */
function useRemembered<Value>(key: string) {
  const [, redraw] = useReducer((count: number) => count + 1, 0);
  const remember = (value: Value) => {
    remembered.set(key, value);
    redraw();
  };
  return [remembered.get(key) as Value | undefined, remember] as const;
}

/** Which RetroAchievements game a shortcut launches. */
export function useGameStatus(appId: number): PanelStatus {
  const accountVersion = useAccountVersion();
  const [status, remember] = useRemembered<PanelStatus>(`status/${accountVersion}/${appId}`);

  // biome-ignore lint/correctness/useExhaustiveDependencies: `remember` is new on each render, and a new account needs a new answer
  useEffect(() => {
    if (isOnAnotherDevice(appId)) return remember({ state: "elsewhere" });
    let wanted = true;
    getLaunchCommand(appId)
      .then(identify)
      .then(
        (next) => wanted && remember(next),
        (error) => {
          reportProblem("Could not identify a game.", error);
          if (wanted) remember({ state: "failed" });
        },
      );
    return () => {
      wanted = false;
    };
  }, [appId, accountVersion]);

  return status ?? { state: "checking" };
}

/** The RetroAchievements game, once it is known. */
export const gameOf = (status: PanelStatus): RaGame | undefined => ("game" in status ? status.game : undefined);

/**
 * One part of the game's details. `outdated` means that newer ones could not be loaded,
 * and `loading` that there are none to show yet.
 */
export function useDetails<Part extends keyof Details>(part: Part, appId: number, status: PanelStatus) {
  const game = gameOf(status);
  const accountVersion = useAccountVersion();
  const [data, remember] = useRemembered<Details[Part]>(`${part}/${accountVersion}/${game?.id}`);
  const [outdated, setOutdated] = useState(false);
  const [timesClosed, countClosed] = useReducer((count: number) => count + 1, 0);

  useEffect(() => onGameClosed(appId, countClosed), [appId]);

  // biome-ignore lint/correctness/useExhaustiveDependencies: `remember` is new on each render, and playing or a new account needs new details
  useEffect(() => {
    if (!game) return;
    let wanted = true;
    let loaded = false;
    setOutdated(false);

    if (!data) {
      savedDetails(part, game).then(
        (saved) => wanted && !loaded && saved && remember(saved),
        () => {}, // only a head start: the call below reports what is wrong
      );
    }
    const load = async () => {
      try {
        const answer = await loadDetails(part, game);
        if (!wanted) return;
        if ("error" in answer) return setOutdated(true);
        loaded = true;
        remember(answer.data);
      } catch (error) {
        reportProblem(`Could not load the ${part} of a game.`, error);
        if (wanted) setOutdated(true);
      }
    };
    const timer = window.setTimeout(load, SETTLE_MS);
    return () => {
      wanted = false;
      window.clearTimeout(timer);
    };
  }, [part, game?.id, accountVersion, timesClosed]);

  return { data, outdated, loading: status.state === "checking" || (game !== undefined && !data && !outdated) };
}
