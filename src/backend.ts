import { callable } from "@decky/api";

/** One of the states in docs/SPEC.md. The Python side always gives exactly one. */
export type GameStatus =
  | { state: "matched" | "no-set"; file: string; game: RaGame }
  | { state: "unknown-hash"; file: string; hash: string; system: string }
  | { state: "unreadable"; file: string; reason: "missing" | "unsupported" | "damaged" }
  | { state: "unavailable"; file: string; reason: "key-rejected" | "no-answer" }
  | { state: "signed-out"; file: string }
  | { state: "not-a-rom" };

export interface RaGame {
  id: number;
  title: string;
  system: string;
  achievements: number;
  points: number;
}

export type SignInResult = { username: string } | { error: "key-rejected" | "unknown-user" | "no-answer" };

/**
 * Decky prints the arguments of every backend call to the console, and Steam saves the console to a log file.
 * An object is sent as its JSON but printed as "[object Object]", which keeps the key out of that file.
 */
interface Unprinted {
  toJSON(): string;
}

const callSignIn = callable<[username: string, key: Unprinted], SignInResult>("sign_in");

export const signIn = (username: string, key: string) => callSignIn(username, { toJSON: () => key });
export const signOut = callable<[], void>("sign_out");
export const getUsername = callable<[], string | null>("get_username");
export const identify = callable<[command: string], GameStatus>("identify");
export const logWarning = callable<[message: string], void>("log_warning");
