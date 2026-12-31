import { act, type FC } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { connectLaunchScreen } from "../src/steam/launchScreen";

const steam = vi.hoisted(() => ({ store: undefined as unknown, components: new Map<string, unknown>() }));

vi.mock("@decky/ui", () => ({
  findVar: (matches: (value: unknown) => boolean) => [undefined, null, 1, {}, steam.store].find(matches),
}));
vi.mock("@decky/api", () => ({
  routerHook: {
    addGlobalComponent: (name: string, component: unknown) => steam.components.set(name, component),
    removeGlobalComponent: (name: string) => steam.components.delete(name),
  },
}));

const SHORTCUT = { appid: 26, BIsShortcut: () => true, GetGameID: () => "9000" };
const STEAM_GAME = { appid: 70, BIsShortcut: () => false, GetGameID: () => "70" };

let launches: Map<string, number>;
let started: Set<(actionId: number, gameId: string, action: string) => void>;
let ended: Set<(actionId: number) => void>;
let disconnect: () => void;
let wanted: boolean;
const report = vi.fn();

const register =
  <T,>(listeners: Set<T>) =>
  (listener: T) => {
    listeners.add(listener);
    return { unregister: () => listeners.delete(listener) };
  };
const start = (actionId: number, gameId: string, action = "LaunchApp") => {
  for (const listener of started) listener(actionId, gameId, action);
};
const end = (actionId: number) => {
  for (const listener of ended) listener(actionId);
};

/** What the plugin adds to Steam's page. */
function style(): string {
  const page = document.createElement("div");
  const root = createRoot(page);
  const [Style] = [...steam.components.values()] as FC[];
  act(() => root.render(<Style />));
  const text = page.textContent ?? "";
  act(() => root.unmount());
  return text;
}

beforeEach(() => {
  launches = new Map();
  started = new Set();
  ended = new Set();
  wanted = true;
  report.mockReset();
  steam.components.clear();
  steam.store = {
    GetActiveLaunches: () => launches.entries(),
    AddActiveLaunch: (app: string, actionId: number) => launches.set(app, actionId),
    RemoveActiveLaunch: (app: string) => launches.delete(app),
  };
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.stubGlobal("appStore", { allApps: [STEAM_GAME, SHORTCUT] });
  vi.stubGlobal("SteamClient", {
    Apps: { RegisterForGameActionStart: register(started), RegisterForGameActionEnd: register(ended) },
  });
  disconnect = connectLaunchScreen(() => wanted, report);
});

afterEach(() => {
  disconnect();
  vi.unstubAllGlobals();
});

test("files the launch of a non-Steam game where the launch screen looks for it", () => {
  start(5, "9000");
  expect([...launches]).toEqual([["26", 5]]);
  expect(style()).toContain("32vh");
  end(4);
  expect(launches.size).toBe(1);
  end(5);
  expect(launches.size).toBe(0);
  expect(style()).toContain("32vh"); // the screen still has to fade out
});

test("leaves Steam games, and everything that is not a launch, alone", () => {
  start(5, "9000", "InstallApp");
  start(6, "70");
  expect(launches.size).toBe(0);
  expect(style()).toBe("");
});

test("gives the launch screen of a Steam game its own look back", () => {
  start(5, "9000");
  end(5);
  start(6, "70");
  expect(style()).toBe("");
});

test("does nothing when the player has turned it off", () => {
  wanted = false;
  start(5, "9000");
  expect(launches.size).toBe(0);
  expect(style()).toBe("");
});

test("undoes everything, also during a launch", () => {
  start(5, "9000");
  disconnect();
  expect([launches.size, started.size, ended.size, steam.components.size]).toEqual([0, 0, 0, 0]);
});

test("reports that it cannot find Steam's launches", () => {
  steam.store = undefined;
  connectLaunchScreen(() => true, report)();
  expect(report).toHaveBeenCalledOnce();
});
