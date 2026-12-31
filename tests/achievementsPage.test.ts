import { afterEach, beforeEach, expect, test, vi } from "vitest";
import type { Achievement } from "../src/backend";
import { type AchievementsPage, connectAchievementsPage } from "../src/steam/achievementsPage";

const steam = vi.hoisted(() => ({ variables: [] as unknown[], navigate: (_path: string) => {} }));

vi.mock("@decky/ui", async () => ({
  ...(await vi.importActual<object>("@decky/ui/dist/utils/patcher.js")),
  findVar: (matches: (value: unknown) => boolean) => steam.variables.find(matches),
  Navigation: { Navigate: (path: string) => steam.navigate(path) },
}));

class AssetUrls {
  BuildCachedAchievementIconURL(appId: number, icon: string) {
    return `/clientassets/achievements/${appId}/${icon}`;
  }
}

const BADGE = "https://media/1.png";
const achievement = (id: number, unlocked: number | null): Achievement => ({
  id,
  title: `Title ${id}`,
  description: "",
  points: 5,
  type: null,
  badge: BADGE,
  lockedBadge: BADGE,
  rate: 12.5,
  unlocked,
  hardcore: false,
});
const sets = [
  { id: 7, name: null, achievements: [achievement(1, 1000), achievement(2, null)] },
  { id: 8, name: "Bonus", achievements: [achievement(3, 2000)] },
];

const report = vi.fn();
let cache: Map<string, { data: unknown; updatedAt: number }>;
let urls: AssetUrls;
let page: AchievementsPage | null;

const cached = (...key: unknown[]) => cache.get(JSON.stringify(["achievements", 1, ...key]));

beforeEach(() => {
  vi.stubGlobal("App", { m_CurrentUser: { strSteamID: "765" } });
  vi.spyOn(console, "debug").mockImplementation(() => {});
  report.mockReset();
  steam.navigate = vi.fn();
  cache = new Map();
  urls = new AssetUrls();
  const queryClient = {
    getQueryCache() {},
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
  page?.open(1, sets);
  expect(cached("schema_v2")?.data).toMatchObject({
    appid: 1,
    groups: [
      { id: 0, achievements: [{ internal_key: 1, groupid: 0 }, { internal_key: 2 }] },
      { id: 1, name: "Bonus", achievements: [{ internal_key: 3, groupid: 1, icon_achieved: BADGE }] },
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

test("lets our icons through and leaves Steam's alone", () => {
  expect(urls.BuildCachedAchievementIconURL(1, BADGE)).toBe(BADGE);
  expect(urls.BuildCachedAchievementIconURL(1, "a.jpg")).toBe("/clientassets/achievements/1/a.jpg");
});

test("leaves nothing behind", () => {
  const original = AssetUrls.prototype.BuildCachedAchievementIconURL;
  page?.open(1, sets);
  page?.disconnect();
  page = null;
  expect(cache.size).toBe(0);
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
  page?.open(1, sets);
  expect(report).toHaveBeenCalledOnce();
  expect(steam.navigate).not.toHaveBeenCalled();
});
