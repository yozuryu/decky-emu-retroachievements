// Checks every non-Steam game at once. The scan goes on while the panel is closed, so its state is kept here.
import { useSyncExternalStore } from "react";
import { identify, isWaiting, type ScannedGame, type ServiceProblem, savedScan, saveScan } from "./backend";
import { reportProblem } from "./log";
import { getLaunchCommand, listShortcuts } from "./steam/shortcut";

export interface Scan {
  /** The games in the library that were scanned, now or earlier. */
  games: ScannedGame[];
  time: number | null;
  running: Progress | null;
  /** Why the last scan ended early. */
  problem: ServiceProblem | null;
}

export interface Progress {
  /** What this scan has found so far. */
  games: ScannedGame[];
  total: number;
  /** The game that is being checked. */
  name: string;
  /** Whether it has to wait to stay within RetroAchievements' limit. */
  waiting: boolean;
}

/** How a scan ended by itself. */
export type ScanEnd = Pick<Scan, "games" | "problem">;

const WAITING_CHECK_MS = 1_000;

const NOTHING: Scan = { games: [], time: null, running: null, problem: null };
let scan = NOTHING;
let stop: (() => void) | null = null;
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

/** Stops at once. The backend still finishes the game it is checking, and keeps its hash. */
export const stopScan = () => stop?.();

/** Gives null if the player stopped it. */
export async function startScan(): Promise<ScanEnd | null> {
  if (scan.running) return null;
  const shortcuts = listShortcuts();
  const found: ScannedGame[] = [];
  let problem: ServiceProblem | null = null;
  let interrupted = false;

  const stopped = new Promise<null>((resolve) => {
    stop = () => resolve(null);
  });
  const timer = window.setInterval(showWaiting, WAITING_CHECK_MS);

  for (const { appId, name } of shortcuts) {
    update({ running: { games: [...found], total: shortcuts.length, name, waiting: false }, problem: null });
    const status = await Promise.race([check(appId), stopped]);
    if (!status || status.state === "signed-out") {
      interrupted = true;
      break;
    }
    if (status.state === "unavailable") {
      problem = status.reason; // it would be the same for the others
      break;
    }
    found.push({ appId, name, status });
  }

  window.clearInterval(timer);
  stop = null;
  const latest = new Map([...scan.games, ...found].map((game) => [game.appId, game]));
  const games = shortcuts.flatMap(({ appId }) => latest.get(appId) ?? []);
  update({ games, running: null, problem });
  if (found.length > 0) update({ time: await saveScan(games) });
  return interrupted ? null : { games, problem };
}

async function showWaiting() {
  const before = scan.running;
  const waiting = await isWaiting().catch(() => false);
  // The scan may have moved on to the next game in the meantime.
  if (before && scan.running === before && before.waiting !== waiting) update({ running: { ...before, waiting } });
}

async function check(appId: number): Promise<ScannedGame["status"]> {
  try {
    return await identify(await getLaunchCommand(appId));
  } catch (error) {
    reportProblem("Could not scan a game.", error);
    return { state: "failed" };
  }
}
