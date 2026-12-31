// Checks every non-Steam game at once. The scan goes on while the panel is closed, so its state is kept here.
import { useSyncExternalStore } from "react";
import { identify, type ScannedGame, type ServiceProblem, savedScan, saveScan } from "./backend";
import { reportProblem } from "./log";
import { getLaunchCommand, listShortcuts } from "./steam/shortcut";

export interface Scan {
  /** The games in the library that were scanned, now or earlier. */
  games: ScannedGame[];
  time: number | null;
  running: { done: number; total: number; name: string } | null;
  /** Why the last scan ended early. */
  problem: ServiceProblem | null;
}

const NOTHING: Scan = { games: [], time: null, running: null, problem: null };
let scan = NOTHING;
let stopping = false;
const listeners = new Set<() => void>();

function update(change: Partial<Scan>) {
  scan = { ...scan, ...change };
  for (const listener of listeners) listener();
}

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};

export const useScan = () => useSyncExternalStore(subscribe, () => scan);

export async function loadSavedScan() {
  if (scan.time || scan.running) return;
  const saved = await savedScan();
  if (saved && !scan.running) update(saved);
}

export const forgetScan = () => update(NOTHING);

export const stopScan = () => {
  stopping = true;
};

export async function startScan() {
  if (scan.running) return;
  stopping = false;
  const shortcuts = listShortcuts();
  const found = new Map(scan.games.map((game) => [game.appId, game]));
  let problem: ServiceProblem | null = null;
  let isNew = false;

  for (const [done, { appId, name }] of shortcuts.entries()) {
    if (stopping) break;
    update({ running: { done, total: shortcuts.length, name }, problem: null });
    const status = await check(appId);
    if (status.state === "signed-out") break;
    if (status.state === "unavailable") {
      problem = status.reason; // it would be the same for the others
      break;
    }
    found.set(appId, { appId, name, status });
    isNew = true;
  }

  const games = shortcuts.flatMap(({ appId }) => found.get(appId) ?? []);
  update({ games, running: null, problem });
  if (isNew) update({ time: await saveScan(games) });
}

async function check(appId: number): Promise<ScannedGame["status"]> {
  try {
    return await identify(await getLaunchCommand(appId));
  } catch (error) {
    reportProblem("Could not scan a game.", error);
    return { state: "failed" };
  }
}
