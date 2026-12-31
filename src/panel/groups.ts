import type { ScannedGame } from "../backend";
import { listShortcuts } from "../steam/shortcut";

type State = ScannedGame["status"]["state"];

const GROUPS: { id: string; label: string; color: string; states: State[] }[] = [
  { id: "matched", label: "With achievements", color: "#59bf40", states: ["matched"] },
  { id: "no-set", label: "No achievements yet", color: "#4a8fc7", states: ["no-set"] },
  { id: "unknown", label: "Unknown version", color: "#d9a336", states: ["unknown-hash"] },
  { id: "unreadable", label: "Could not be read", color: "#c9573f", states: ["unreadable", "failed"] },
  { id: "not-emulated", label: "Not emulated", color: "#5b626b", states: ["not-a-rom"] },
];

/** The games by outcome, with the empty groups. */
export const groupByOutcome = (games: ScannedGame[]) =>
  GROUPS.map((group) => ({ ...group, games: games.filter(({ status }) => group.states.includes(status.state)) }));

/** The scanned games that are still in the library, by outcome. Empty groups are left out. */
export function groupGames(games: ScannedGame[]) {
  const library = new Set(listShortcuts().map(({ appId }) => appId));
  const known = games.filter(({ appId }) => library.has(appId));
  const groups = groupByOutcome(known).filter((group) => group.games.length > 0);
  return { groups, known: known.length, unscanned: library.size - known.length };
}
