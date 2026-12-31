import type { ComponentType } from "react";
import { flushSync } from "react-dom";
import { createRoot } from "react-dom/client";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import type { Achievement, Friend } from "../src/backend";
import { type AchievementsPage, connectAchievementsPage } from "../src/steam/achievementsPage";

const steam = vi.hoisted(() => ({
  variables: [] as unknown[],
  navigate: (_path: string) => {},
  path: "",
  components: new Map<string, ComponentType>(),
}));

vi.mock("@decky/api", () => ({
  routerHook: {
    addGlobalComponent: (name: string, component: ComponentType) => steam.components.set(name, component),
    removeGlobalComponent: (name: string) => steam.components.delete(name),
  },
}));

vi.mock("@decky/ui", async () => ({
  ...(await vi.importActual<object>("@decky/ui/dist/utils/patcher.js")),
  findVar: (matches: (value: unknown) => boolean) => steam.variables.find(matches),
  Navigation: { Navigate: (path: string) => steam.navigate(path) },
  Router: {
    WindowStore: {
      GamepadUIMainWindowInstance: {
        m_history: {
          listen: () => () => {},
          get location() {
            return { pathname: steam.path };
          },
        },
      },
    },
  },
}));

class AssetUrls {
  BuildCachedAchievementIconURL(appId: number, icon: string) {
    return `/clientassets/achievements/${appId}/${icon}`;
  }
}

const BADGE = "https://media/1.png";
const achievement = (id: number, unlocked: number | null, hardcore = false): Achievement => ({
  id,
  title: `Title ${id}`,
  description: "",
  points: 5,
  type: null,
  badge: BADGE,
  lockedBadge: BADGE,
  rate: 12.5,
  hardcoreRate: 10,
  unlocked,
  hardcore,
});
const sets = [
  { id: 7, name: null, achievements: [achievement(1, 1000, true), achievement(2, null)] },
  { id: 8, name: "Bonus", achievements: [achievement(3, 2000)] },
];

const friends: Friend[] = [
  {
    username: "Friend",
    sets: [
      { id: 7, name: null, achievements: [achievement(1, 500), achievement(2, 600, true)] },
      { id: 8, name: "Bonus", achievements: [] },
    ],
  },
];

const report = vi.fn();
let cache: Map<string, { data: unknown; updatedAt: number }>;
let urls: AssetUrls;
let page: AchievementsPage | null;

const entry = (...key: unknown[]) => cache.get(JSON.stringify(key))?.data;
const cached = (...key: unknown[]) => cache.get(JSON.stringify(["achievements", 1, ...key]));

/** The style the plugin adds while Steam shows an address. */
function styleAt(path: string): string {
  steam.path = path;
  const place = document.createElement("div");
  const root = createRoot(place);
  flushSync(() => root.render([...steam.components].map(([name, Style]) => <Style key={name} />)));
  const style = place.textContent ?? "";
  root.unmount();
  return style;
}
/** Which of the icons Steam got are marked by the style for an address. */
function marked(path: string): number[] {
  const owner = /#emu-ra-hardcore,"\]\[src\*="(,\w+,)"/.exec(styleAt(path))?.[1] ?? "nobody";
  const schema = entry("achievements", 1, "schema_v2") as {
    groups: { achievements: { internal_key: number; icon_achieved: string }[] }[];
  };
  const icons = schema.groups.flatMap((group) => group.achievements);
  return icons.filter((icon) => icon.icon_achieved.includes(owner)).map((icon) => icon.internal_key);
}

beforeEach(() => {
  vi.stubGlobal("App", { m_CurrentUser: { strSteamID: "765" } });
  vi.spyOn(console, "debug").mockImplementation(() => {});
  report.mockReset();
  steam.navigate = vi.fn();
  cache = new Map();
  urls = new AssetUrls();
  const queryClient = {
    getQueryCache() {},
    setQueryDefaults: vi.fn(),
    setQueryData: (key: unknown[], data: unknown, { updatedAt }: { updatedAt: number }) =>
      cache.set(JSON.stringify(key), { data, updatedAt }),
    removeQueries({ queryKey }: { queryKey: unknown[] }) {
      const start = JSON.stringify(queryKey).slice(0, -1);
      for (const key of cache.keys()) if (key.startsWith(start)) cache.delete(key);
    },
  };
  steam.variables = [null, () => {}, queryClient, urls];
  page = connectAchievementsPage(report);
});

afterEach(() => {
  page?.disconnect();
  vi.unstubAllGlobals();
});

test("gives Steam every set and opens its page", () => {
  page?.open(1, sets, []);
  expect(cached("schema_v2")?.data).toMatchObject({
    appid: 1,
    groups: [
      { id: 0, achievements: [{ internal_key: 1, groupid: 0 }, { internal_key: 2 }] },
      { id: 1, name: "Bonus", achievements: [{ internal_key: 3, groupid: 1, icon_unachieved: BADGE }] },
    ],
  });
  expect(cached("globalpercentages")?.data).toEqual({ percentages: { 1: 12.5, 2: 12.5, 3: 12.5 } });
  expect(cached("user_achievements", "765")?.data).toMatchObject({
    steamid: "765",
    achievements: { 1: { unlocked: true, unlock_time: 1000 }, 3: { unlock_time: 2000 } },
    groups: { 0: { completed_achievements: 1, is_completed: false }, 1: { is_completed: true } },
  });
  // Otherwise Steam would replace it with Valve's answer.
  expect(cached("schema_v2")?.updatedAt).toBeGreaterThan(Date.now() + 24 * 60 * 60 * 1000);
  expect(steam.navigate).toHaveBeenCalledExactlyOnceWith("/library/app/1/achievements/my/individual");
});

test("gives Steam the players to compare with", () => {
  page?.open(1, sets, friends);
  const { played_ever } = entry("FriendsGameplayInfo", "765", 1, true) as { played_ever: { steamid: string }[] };
  expect(played_ever).toHaveLength(1);
  const [{ steamid }] = played_ever;
  expect(entry("PlayerLinkDetails", steamid)).toMatchObject({ public_data: { steamid, persona_name: "Friend" } });
  expect(cached("user_achievements", steamid)?.data).toMatchObject({
    achievements: { 1: { unlock_time: 500 }, 2: { unlock_time: 600 } },
    groups: { 0: { is_completed: true }, 1: { completed_achievements: 0, is_completed: false } },
  });

  page?.open(1, sets, friends); // the same player keeps the same number
  expect(entry("FriendsGameplayInfo", "765", 1, true)).toMatchObject({ played_ever: [{ steamid }] });
});

test("marks what the player on the page unlocked in hardcore", () => {
  page?.open(1, sets, friends);
  const { played_ever } = entry("FriendsGameplayInfo", "765", 1, true) as { played_ever: { steamid: string }[] };
  const accountId = BigInt(played_ever[0].steamid) - 76561197960265728n;
  expect(marked("/library/app/1/achievements/my/individual")).toEqual([1]);
  expect(marked(`/library/app/1/achievements/friend/${accountId}/individual`)).toEqual([2]);
  expect(styleAt("/library/app/1/achievements/my/individual")).toContain("UserPic/Friend.png");
  for (const path of ["/library/app/2/achievements/my/individual", "/library/app/1", "/library/home"])
    expect(styleAt(path)).toBe("");
});

test("lets our icons through and leaves Steam's alone", () => {
  expect(urls.BuildCachedAchievementIconURL(1, BADGE)).toBe(BADGE);
  expect(urls.BuildCachedAchievementIconURL(1, "a.jpg")).toBe("/clientassets/achievements/1/a.jpg");
});

test("leaves nothing behind", () => {
  const original = AssetUrls.prototype.BuildCachedAchievementIconURL;
  page?.open(1, sets, friends);
  page?.disconnect();
  page = null;
  expect(cache.size).toBe(0);
  expect(steam.components.size).toBe(0);
  expect(original).not.toBe(AssetUrls.prototype.BuildCachedAchievementIconURL);
  expect(urls.BuildCachedAchievementIconURL(1, BADGE)).not.toBe(BADGE);
});

test("reports once and is absent when Steam has changed", () => {
  steam.variables = [];
  expect(connectAchievementsPage(report)).toBeNull();
  expect(report).toHaveBeenCalledOnce();
});

test("reports a problem while opening instead of failing", () => {
  vi.stubGlobal("App", undefined);
  page?.open(1, sets, friends);
  expect(report).toHaveBeenCalledOnce();
  expect(steam.navigate).not.toHaveBeenCalled();
});
