import { type Details, loadPlayer } from "../backend";
import { gameOf, type PanelStatus } from "../gameData";
import type { AchievementsPage } from "../steam/achievementsPage";

/** Opens Steam's achievements page for the user, or for a player they follow. */
export type OpenAchievements = (player?: string) => void;

/** Null if there is nothing to open. */
export function achievementsOpener(
  page: AchievementsPage | null,
  appId: number,
  status: PanelStatus,
  progress: Details["progress"] | undefined,
  friends: Details["friends"] | undefined,
): OpenAchievements | null {
  const game = gameOf(status);
  if (!page || !game || !progress) return null;
  const content = {
    username: progress.username,
    sets: progress.sets,
    followed: friends?.followed ?? [],
    friends: friends?.friends ?? [],
    loadPlayer: (username: string) => loadPlayer(game, username),
  };
  return (player) => page.open(appId, content, player);
}
