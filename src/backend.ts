import { callable } from "@decky/api";

/** One of the states in docs/SPEC.md. The Python side always gives exactly one. */
export type GameStatus =
  | { state: "matched" | "no-set"; file: string; game: RaGame }
  | { state: "unknown-hash"; file: string; hash: string; system: string }
  | { state: "unreadable"; file: string; reason: "missing" | "unsupported" | "damaged" }
  | { state: "unavailable"; file: string; reason: ServiceProblem }
  | { state: "signed-out"; file: string }
  | { state: "not-a-rom" };

export type ServiceProblem = "key-rejected" | "no-answer";

export interface RaGame {
  id: number;
  title: string;
  system: string;
  systemId: number;
  achievements: number;
  points: number;
}

/** Times are in seconds, dates in seconds since 1970. */
export interface Achievement {
  id: number;
  title: string;
  description: string;
  points: number;
  /** What the makers of the set say about it. A win condition is what beats the game. */
  type: "progression" | "win_condition" | "missable" | null;
  badge: string;
  lockedBadge: string;
  /** Percentage of the game's players who have it. */
  rate: number;
  /** The same for those who unlocked it in hardcore mode. */
  hardcoreRate: number;
  unlocked: number | null;
  hardcore: boolean;
}

export interface AchievementSet {
  id: number;
  /** Null for the game's main set. */
  name: string | null;
  achievements: Achievement[];
}

/** A player the user follows. */
export interface Friend {
  username: string;
  playtime: number | null;
  /** Holds only the achievements this player has. */
  sets: AchievementSet[];
}

export interface RankedUser {
  username: string;
  points: number;
  time: number | null;
}

export interface LeaderboardEntry {
  username: string;
  score: string;
  rank: number;
}

/** What the Python side can tell about a game, by part. */
export interface Details {
  progress: {
    username: string;
    boxArt: string | null;
    screenshots: (string | null)[];
    developer: string | null;
    publisher: string | null;
    genre: string | null;
    released: number | null;
    releasedPrecision: "day" | "month" | "year" | null;
    players: number;
    playtime: number | null;
    lastPlayed: number | null;
    award: "beaten-softcore" | "beaten-hardcore" | "completed" | "mastered" | null;
    forumTopic: number | null;
    sets: AchievementSet[];
  };
  friends: {
    /** Everyone the user follows. */
    followed: string[];
    /** Those of them who have played the game, as far as is known, and the progress of the first few. */
    played: string[];
    friends: Friend[];
  };
  community: {
    comments: { username: string; text: string; time: number }[];
    totalComments: number;
    latestMasters: RankedUser[];
    highScores: RankedUser[];
    leaderboards: {
      id: number;
      title: string;
      description: string;
      best: LeaderboardEntry | null;
      own: LeaderboardEntry | null;
    }[];
  };
  times: { beat: number | null; master: number | null };
}

/** A newer version of the plugin, with what Decky needs to install it. */
export interface Update {
  name: string;
  version: string;
  address: string;
  /** The SHA-256 of the zip. */
  hash: string;
}

export interface VersionCheck {
  current: string;
  update: Update | null;
  /** Whether GitHub could not be asked. */
  failed: boolean;
}

/** What to show on game pages. */
export interface Settings {
  /** Which achievements can be missed. */
  missable: boolean;
  /** How many of the achievements for beating the game are done. */
  story: boolean;
  /** Steam's launch screen, also for non-Steam games. */
  launch: boolean;
  /** The console of an emulated game, on its cover. */
  badge: boolean;
  badgeStyle: BadgeStyle;
  /** Where a fold or a plain icon goes. */
  badgeCorner: Corner;
  /** Where a spine goes. */
  badgeEdge: Edge;
  /** What is written on a spine. */
  badgeName: ConsoleName;
}

export type BadgeStyle = "fold" | "spine" | "plain";
export type ConsoleName = "long" | "short";
export type Corner = "top-right" | "top-left" | "bottom-right" | "bottom-left";
export type Edge = "top" | "bottom" | "left" | "right";

export type SignInResult = { username: string } | { error: ServiceProblem | "unknown-user" };

/**
 * Decky prints the arguments of every backend call to the console, and Steam saves the console to a log file.
 * An object is sent as its JSON but printed as "[object Object]", which keeps the key out of that file.
 */
interface Unprinted {
  toJSON(): string;
}

const callSignIn = callable<[username: string, key: Unprinted], SignInResult>("sign_in");
const callSavedDetails = callable<[part: string, gameId: number], unknown>("saved_details");
const callLoadPlayer = callable<
  [systemId: number, gameId: number, username: string],
  { data: AchievementSet[] } | { error: ServiceProblem }
>("load_player");
const callLoadDetails = callable<[part: string, systemId: number, gameId: number], unknown>("load_details");

export const signIn = (username: string, key: string) => callSignIn(username, { toJSON: () => key });
export const signOut = callable<[], void>("sign_out");
export const getUsername = callable<[], string | null>("get_username");
export const getSettings = callable<[], Settings>("get_settings");
/** RetroAchievements' number for the console a launch command is for, or null if it does not say. */
export const consoleOf = callable<[command: string], number | null>("console");
export const saveSettings = callable<[settings: Settings], void>("save_settings");
export const identify = callable<[command: string], GameStatus>("identify");
/** Whether requests to RetroAchievements are held back for now, to stay within its limit. */
export const isWaiting = callable<[], boolean>("is_waiting");
/** The outcome for one game of the last scan. "failed" means that something unexpected went wrong. */
export interface ScannedGame {
  appId: number;
  name: string;
  status: GameStatus | { state: "failed" };
}

export const savedScan = callable<[], { time: number; games: ScannedGame[] } | null>("saved_scan");
/** Gives the time that is saved with it. */
export const saveScan = callable<[games: ScannedGame[]], number>("save_scan");
export const savedData = callable<[], { hashes: number; lists: number; bytes: number }>("saved_data");
export const clearSavedData = callable<[], void>("clear_saved_data");
/** Looks for a newer version, which asks GitHub at most once a day unless `again` is set. */
export const checkForUpdate = callable<[again: boolean], VersionCheck>("check_for_update");
export const logWarning = callable<[message: string], void>("log_warning");

/** The last known details, however old. */
export const savedDetails = <Part extends keyof Details>(part: Part, game: RaGame) =>
  callSavedDetails(part, game.id) as Promise<Details[Part] | null>;

/** Recent details, which may have to come from RetroAchievements. */
export const loadDetails = <Part extends keyof Details>(part: Part, game: RaGame) =>
  callLoadDetails(part, game.systemId, game.id) as Promise<{ data: Details[Part] } | { error: ServiceProblem }>;

/** What another player unlocked in a game, by set. */
export async function loadPlayer(game: RaGame, username: string): Promise<AchievementSet[]> {
  const answer = await callLoadPlayer(game.systemId, game.id, username);
  if ("error" in answer) throw new Error(answer.error);
  return answer.data;
}
