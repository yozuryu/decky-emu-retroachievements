import { act, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { accountChanged } from "../src/account";
import type { GameStatus } from "../src/backend";
import { RaPanel } from "../src/RaPanel";

const backend = vi.hoisted(() => ({ identify: (_command: string): Promise<unknown> => Promise.resolve() }));

vi.mock("@decky/api", () => ({
  callable: (method: string) => (argument: string) =>
    method === "identify" ? backend.identify(argument) : Promise.resolve(),
}));
vi.mock("@decky/ui", () => ({ Focusable: ({ children }: { children: ReactNode }) => <div>{children}</div> }));

const game = { id: 7, title: "Homebrew Deluxe", system: "NES", achievements: 5, points: 50 };
const file = "game.nes";
const unregister = vi.fn();
let answers: boolean;
let root: Root;
let page: HTMLElement;

const open = (appId = 1) => act(async () => root.render(<RaPanel appId={appId} name="My shortcut" />));

beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.spyOn(console, "warn").mockImplementation(() => {});
  answers = true;
  unregister.mockReset();
  vi.stubGlobal("SteamClient", {
    Apps: {
      RegisterForAppDetails(appId: number, callback: (details: object) => void) {
        if (answers) callback({ strShortcutExe: '"/emu"', strShortcutLaunchOptions: `"/roms/${appId}.nes"` });
        return { unregister };
      },
    },
  });
  page = document.createElement("div");
  root = createRoot(page);
});

afterEach(() => {
  act(() => root.unmount());
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

test.each<[string, GameStatus, string[]]>([
  ["matched", { state: "matched", file, game }, ["Homebrew Deluxe", "NES", "5 achievements", "50 points"]],
  ["no achievements", { state: "no-set", file, game }, ["Homebrew Deluxe", "no achievements yet"]],
  [
    "unknown version",
    { state: "unknown-hash", file, hash: "abc", system: "NES" },
    ["My shortcut", "does not know", file, "abc"],
  ],
  ["missing file", { state: "unreadable", file, reason: "missing" }, ["My shortcut", "missing", file]],
  ["unsupported file", { state: "unreadable", file, reason: "unsupported" }, ["cannot identify this kind", file]],
  ["damaged file", { state: "unreadable", file, reason: "damaged" }, ["damaged", file]],
  ["old key", { state: "unavailable", file, reason: "key-rejected" }, ["Sign in again"]],
  ["no answer", { state: "unavailable", file, reason: "no-answer" }, ["did not answer"]],
  ["signed out", { state: "signed-out", file }, ["Sign in to RetroAchievements"]],
  ["not a ROM", { state: "not-a-rom" }, ["does not look like an emulated game"]],
])("explains the state: %s", async (_name, status, texts) => {
  backend.identify = vi.fn(async () => status);
  await open();
  for (const text of texts) expect(page.textContent).toContain(text);
  expect(backend.identify).toHaveBeenCalledExactlyOnceWith('"/emu" "/roms/1.nes"');
  expect(unregister).toHaveBeenCalledOnce();
});

test("checks again when the player signs in", async () => {
  backend.identify = async () => ({ state: "signed-out", file });
  await open();
  backend.identify = async () => ({ state: "matched", file, game });
  await act(async () => accountChanged());
  expect(page.textContent).toContain("Homebrew Deluxe");
});

test("ignores a late answer for the previous game", async () => {
  const waiting: ((status: GameStatus) => void)[] = [];
  backend.identify = () => new Promise((resolve) => waiting.push(resolve));
  await open(1);
  await open(2);
  await act(async () => waiting[1]({ state: "matched", file, game }));
  await act(async () => waiting[0]({ state: "not-a-rom" }));
  expect(page.textContent).toContain("Homebrew Deluxe");
});

test("says so when Steam does not answer", async () => {
  vi.useFakeTimers();
  answers = false;
  await open();
  expect(page.textContent).toContain("Checking");
  await act(async () => vi.advanceTimersByTime(60_000));
  expect(page.textContent).toContain("Something went wrong");
  expect(unregister).toHaveBeenCalledOnce();
});
