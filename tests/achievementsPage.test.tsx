import { QueryClient, QueryObserver } from "@tanstack/query-core";
import type { ComponentType } from "react";
import { flushSync } from "react-dom";
import { createRoot } from "react-dom/client";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import type { Achievement, Friend } from "../src/backend";
import { changeSettings } from "../src/settings";
import { type AchievementsPage, connectAchievementsPage } from "../src/steam/achievementsPage";

const steam = vi.hoisted(() => ({
  variables: [] as unknown[],
  navigate: (_path: string) => {},
  path: "",
  components: new Map<string, ComponentType>(),
}));

vi.mock("@decky/api", () => ({
  callable: () => async () => undefined,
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
    playtime: null,
    sets: [
      { id: 7, name: null, achievements: [achievement(1, 500), achievement(2, 600, true)] },
      { id: 8, name: "Bonus", achievements: [] },
    ],
  },
];

const loadPlayer = vi.fn(async (_username: string): Promise<Friend["sets"]> => []);
const content = { username: "Player", sets, followed: ["Friend", "Other"], friends, loadPlayer };

const report = vi.fn();
let cache: QueryClient;
let urls: AssetUrls;
let page: AchievementsPage | null;

const entry = (...key: unknown[]) => cache.getQueryData<unknown>(key);
const cached = (...key: unknown[]) => entry("achievements", 1, ...key);
const followed = () => entry("FriendsGameplayInfo", "765", 1, true) as { played_ever: { steamid: string }[] };
const accountOf = (steamId: string) => BigInt(steamId) - 76561197960265728n;

/** What Steam's page does to show an entry: it asks Valve, and passes along what saves the answer on disk. */
const askValve = vi.fn(async () => "Valve");
const askDisk = vi.fn(async () => "disk");
const show = (...key: unknown[]) =>
  new QueryObserver(cache, {
    queryKey: ["achievements", 1, ...key],
    queryFn: askValve,
    persister: askDisk,
    meta: { steamQueryPersist: { area: "achievements" } },
    staleTime: 600_000,
    retryDelay: 1,
  });

/** The style the plugin adds while Steam shows an address. */
function styleAt(path: string): string {
  steam.path = path;
  const place = document.createElement("div");
  const root = createRoot(place);
  flushSync(() => root.render([...steam.components].map(([name, Style]) => <Style key={name} />)));
  flushSync(() => {}); // runs the effects
  const style = place.textContent ?? "";
  flushSync(() => root.unmount());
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
  cache = new QueryClient();
  loadPlayer.mockReset();
  askValve.mockClear();
  askDisk.mockClear();
  urls = new AssetUrls();
  steam.variables = [null, () => {}, cache, urls];
  page = connectAchievementsPage(report);
});

afterEach(() => {
  page?.disconnect();
  vi.unstubAllGlobals();
});

test("gives Steam every set and opens its page", () => {
  page?.open(1, { ...content, followed: [], friends: [] });
  expect(cached("schema_v2")).toMatchObject({
    appid: 1,
    groups: [
      { id: 0, achievements: [{ internal_key: 1, groupid: 0 }, { internal_key: 2 }] },
      { id: 1, name: "Bonus", achievements: [{ internal_key: 3, groupid: 1, icon_unachieved: BADGE }] },
    ],
  });
  expect(cached("user_achievements", "765")).toMatchObject({
    steamid: "765",
    achievements: { 1: { unlocked: true, unlock_time: 1000 }, 3: { unlock_time: 2000 } },
    groups: { 0: { completed_achievements: 1, is_completed: false }, 1: { is_completed: true } },
  });
  // Otherwise Steam would replace it with Valve's answer.
  expect(cache.getQueryState(["achievements", 1, "schema_v2"])?.dataUpdatedAt).toBeGreaterThan(
    Date.now() + 24 * 60 * 60 * 1000,
  );
  expect(steam.navigate).toHaveBeenCalledExactlyOnceWith("/library/app/1/achievements/my/individual");
});

test("opens the page of a followed player", () => {
  page?.open(1, content, "Friend");
  const accountId = BigInt(followed().played_ever[0].steamid) - 76561197960265728n;
  expect(steam.navigate).toHaveBeenLastCalledWith(`/library/app/1/achievements/friend/${accountId}/individual`);
  page?.open(1, content, "Stranger");
  expect(steam.navigate).toHaveBeenLastCalledWith("/library/app/1/achievements/my/individual");
});

test("gives Steam the players to compare with", () => {
  page?.open(1, content);
  const { played_ever } = followed();
  expect(played_ever).toHaveLength(2);
  const [{ steamid }] = played_ever;
  expect(entry("PlayerLinkDetails", steamid)).toMatchObject({ public_data: { steamid, persona_name: "Friend" } });
  expect(cached("user_achievements", steamid)).toMatchObject({
    achievements: { 1: { unlock_time: 500 }, 2: { unlock_time: 600 } },
    groups: { 0: { is_completed: true }, 1: { completed_achievements: 0, is_completed: false } },
  });

  page?.open(1, content); // the same player keeps the same number
  expect(entry("FriendsGameplayInfo", "765", 1, true)).toMatchObject({ played_ever });
});

test("asks for a player's progress only once the user picks them", async () => {
  page?.open(1, content);
  const other = followed().played_ever[1].steamid;
  expect(loadPlayer).not.toHaveBeenCalled();

  loadPlayer.mockResolvedValue([{ id: 8, name: "Bonus", achievements: [achievement(3, 900, true)] }]);
  const stop = show("user_achievements", other).subscribe(() => {});
  await vi.waitFor(() => expect(cached("user_achievements", other)).toBeDefined());
  expect(cached("user_achievements", other)).toMatchObject({
    steamid: other,
    achievements: { 3: { unlock_time: 900 } },
    groups: { 0: { completed_achievements: 0 }, 1: { is_completed: true } },
  });
  expect(loadPlayer).toHaveBeenCalledExactlyOnceWith("Other");
  expect(marked(`/library/app/1/achievements/friend/${accountOf(other)}/individual`)).toEqual([3]);
  stop();
});

test("shows nothing for a player RetroAchievements does not answer about", async () => {
  page?.open(1, content);
  const other = followed().played_ever[1].steamid;
  loadPlayer.mockRejectedValue(new Error("no-answer"));
  const observer = show("user_achievements", other);
  const stop = observer.subscribe(() => {});
  await vi.waitFor(() => expect(observer.getCurrentResult().isError).toBe(true));
  expect(observer.getCurrentResult().data).toBeUndefined();
  expect(loadPlayer).toHaveBeenCalledOnce();
  stop();
});

test("neither Valve nor Steam's disk is involved in our entries", async () => {
  page?.open(1, content);
  const keys = [["schema_v2"], ["globalpercentages"], ["user_achievements", "765"]];
  for (const { steamid } of followed().played_ever) keys.push(["user_achievements", steamid]);
  const stops = keys.map((key) => show(...key).subscribe(() => {}));
  await vi.waitFor(() => expect(loadPlayer).toHaveBeenCalledOnce());
  page?.open(1, content); // now that Steam's page has set its options
  for (const key of keys) {
    const query = cache.getQueryCache().find({ queryKey: ["achievements", 1, ...key] });
    expect(query?.meta).toBeUndefined();
    expect(query?.gcTime).toBe(Number.POSITIVE_INFINITY);
  }
  expect(askValve).not.toHaveBeenCalled();
  expect(askDisk).not.toHaveBeenCalled();
  for (const stop of stops) stop();
});

test("shows the hardcore percentage for what was unlocked in hardcore", () => {
  page?.open(1, content);
  expect(cached("globalpercentages")).toEqual({ percentages: { 1: 10, 2: 12.5, 3: 12.5 } });
  const { played_ever } = followed();
  const accountId = accountOf(played_ever[0].steamid);
  styleAt(`/library/app/1/achievements/friend/${accountId}/individual`);
  expect(cached("globalpercentages")).toEqual({ percentages: { 1: 12.5, 2: 10, 3: 12.5 } });
});

test("marks what the player on the page unlocked in hardcore", () => {
  page?.open(1, content);
  const { played_ever } = followed();
  const accountId = accountOf(played_ever[0].steamid);
  expect(marked("/library/app/1/achievements/my/individual")).toEqual([1]);
  expect(marked(`/library/app/1/achievements/friend/${accountId}/individual`)).toEqual([2]);
  expect(styleAt("/library/app/1/achievements/my/individual")).toContain("UserPic/Friend.png");
  for (const path of ["/library/app/2/achievements/my/individual", "/library/app/1", "/library/home"])
    expect(styleAt(path)).toBe("");
});

test("marks what can be missed, unless the player turned that off", async () => {
  const missable = { ...achievement(4, null), type: "missable" as const };
  page?.open(1, { ...content, sets: [{ id: 7, name: null, achievements: [missable, achievement(5, null)] }] });
  const path = "/library/app/1/achievements/my/individual";
  const row = (icon: string) => `<div data-tableindex="0"><div><div>
    <div><img src="${icon}"></div><div><div>Title</div><div>Description</div></div>
  </div></div></div>`;
  const schema = cached("schema_v2") as { groups: { achievements: { icon_unachieved: string }[] }[] };
  document.body.innerHTML = schema.groups[0].achievements.map((item) => row(item.icon_unachieved)).join("");
  const rule = styleAt(path)
    .split("\n")
    .find((line) => line.includes("MISSABLE"));
  const titles = document.querySelectorAll(rule?.slice(0, rule.indexOf("::after")) ?? "nothing");
  expect([...titles]).toEqual([document.querySelector("[data-tableindex] div + div > div")]);
  document.body.innerHTML = "";

  await changeSettings({ missable: false });
  expect(styleAt(path)).not.toContain("MISSABLE");
  await changeSettings({ missable: true });
});

test("shows the user's RetroAchievements profile instead of their Steam profile", () => {
  page?.open(1, content);
  const { played_ever } = followed();
  const link = entry("PlayerLinkDetails", played_ever[0].steamid) as { public_data: { sha_digest_avatar: string } };
  const avatar = (hash: string) => `<img src="https://avatars.steamstatic.com/${hash}.jpg">`;
  const name = (text: string) => `<span><span>${text}</span></span>`;
  document.body.innerHTML = `
    <header>${avatar("own")}</header>
    <a href="https://steamcommunity.com/id/me/achievements/1">${avatar("own")}${name("Steam name")}</a>
    <a href="https://steamcommunity.com/profiles/2/achievements/1">${avatar(link.public_data.sha_digest_avatar)}${name("Friend")}</a>
    <div data-tableindex="0"><img src="${BADGE}">${avatar("own")}</div>`;
  const rules = styleAt("/library/app/1/achievements/my/individual").split("\n");
  const targets = (part: string) =>
    rules
      .filter((rule) => rule.includes(part))
      .flatMap((rule) => [...document.querySelectorAll(rule.slice(0, rule.indexOf("{")).replace("::after", ""))]);
  const [header, column, , , row] = document.querySelectorAll("img");
  expect(targets("UserPic/Player.png")).toEqual([column, row]);
  expect(targets("UserPic/Player.png")).not.toContain(header);
  expect(targets('content: "Player"').map((node) => node.textContent)).toEqual(["Steam name"]);
  document.body.innerHTML = "";
});

test("lets our icons through and leaves Steam's alone", () => {
  expect(urls.BuildCachedAchievementIconURL(1, BADGE)).toBe(BADGE);
  expect(urls.BuildCachedAchievementIconURL(1, "a.jpg")).toBe("/clientassets/achievements/1/a.jpg");
});

test("leaves nothing behind", () => {
  const original = AssetUrls.prototype.BuildCachedAchievementIconURL;
  page?.open(1, content);
  page?.disconnect();
  page = null;
  expect(cache.getQueryCache().getAll()).toEqual([]);
  expect(steam.components.size).toBe(0);
  expect(original).not.toBe(AssetUrls.prototype.BuildCachedAchievementIconURL);
  expect(urls.BuildCachedAchievementIconURL(1, BADGE)).not.toBe(BADGE);
});

test("leaves nothing behind when a player's progress arrives late", async () => {
  page?.open(1, content);
  let answer = (_sets: Friend["sets"]) => {};
  loadPlayer.mockReturnValue(new Promise((resolve) => (answer = resolve)));
  const stop = show("user_achievements", followed().played_ever[1].steamid).subscribe(() => {});
  await vi.waitFor(() => expect(loadPlayer).toHaveBeenCalledOnce());
  stop();
  page?.disconnect();
  page = null;
  answer([]);
  await new Promise((resolve) => setTimeout(resolve));
  expect(cache.getQueryCache().getAll()).toEqual([]);
});

test("reports once and is absent when Steam has changed", () => {
  steam.variables = [];
  expect(connectAchievementsPage(report)).toBeNull();
  expect(report).toHaveBeenCalledOnce();
});

test("reports a problem while opening instead of failing", () => {
  vi.stubGlobal("App", undefined);
  page?.open(1, content);
  expect(report).toHaveBeenCalledOnce();
  expect(steam.navigate).not.toHaveBeenCalled();
});
