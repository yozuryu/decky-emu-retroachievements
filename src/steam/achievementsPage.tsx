// Shows RetroAchievements data in Steam's own achievements page. docs/NOTES.md records how this was found.
import { routerHook } from "@decky/api";
import { callOriginal, findVar, Navigation, type Patch, replacePatch } from "@decky/ui";
import { useEffect, useSyncExternalStore } from "react";
import type { Achievement, AchievementSet, Friend } from "../backend";
import { count } from "../format";
import { hardcoreFrame, hardcoreLabel, isHardcore, missableLabel, shownRate } from "../markers";
import { useSettings } from "../settings";
import type { ReportProblem } from "./gamePage";
import { mainWindowHistory } from "./history";

/** Steam's page reads its data from this cache (TanStack Query) and asks Valve only for what is missing or old. */
interface QueryCache {
  getQueryCache(): { build(client: QueryCache, options: QueryOptions & { queryKey: unknown[] }): Query };
  setQueryData(key: unknown[], data: unknown, options: { updatedAt: number }): void;
  removeQueries(filter: { queryKey: unknown[] }): void;
}

interface QueryOptions {
  gcTime?: number;
  queryFn?: () => Promise<unknown>;
  retry?: boolean;
  persister?: undefined;
  meta?: undefined;
}

interface Query {
  setOptions(options?: QueryOptions): void;
}

interface AssetUrls {
  BuildCachedAchievementIconURL(appId: number, icon: string): string;
}

declare const App: { m_CurrentUser: { strSteamID: string } };

const AHEAD_MS = 14 * 24 * 60 * 60 * 1000; // timers cannot be longer than 24 days
const PAGE = /^\/library\/app\/(\d+)\/achievements\/(?:my|friend\/(\d+))\//;
const STYLE = "EmuRetroAchievementsStyle";

// Steam knows players by number, so each RetroAchievements player gets one near the end of the range. Steam gives
// numbers out in order and is far from reaching these.
const FIRST_ACCOUNT_ID = 0xffff0000;
const steamIdOf = (accountId: number) => (76561197960265728n + BigInt(accountId)).toString();

// Steam makes the address of an avatar from a hash, and draws everyone's achievements with the same icons. What it
// cannot be told is written after the "#" of an image's address, where the style below finds it.
const STEAM_DEFAULT_AVATAR = "fef49e7fa7e1997310d705b2a6158ff8dc1cdfeb";
const AVATAR = "#emu-ra-player,";
const HARDCORE = "#emu-ra-hardcore,";
const MISSABLE = "#emu-ra-missable";
const ME = "me";
// To replace a text of Steam's: hides it without leaving room, and shows ours in the same size.
const HIDDEN_TEXT = "font-size: 0; line-height: 0;";
const SHOWN_TEXT = "font-size: 13px; line-height: 17px;";
const FRIENDS_COUNT = 'a[href*="/friendsthatplay/"]';
/** In a row of the list: what holds the icon and then the texts, of which the first is the title. */
const ROW = "[data-tableindex] > div > div:first-child";
const titleOf = (icon: string) => `${ROW} > div:first-child:has(${icon}) + div > div:first-child`;

const has = (value: unknown, ...methods: string[]): boolean =>
  methods.every((method) => typeof (value as Record<string, unknown> | null)?.[method] === "function");

const watchPath = (onChange: () => void) => mainWindowHistory()?.listen(onChange) ?? (() => {});
const currentPath = () => mainWindowHistory()?.location.pathname ?? "";

/** What the page shows about one game. */
export interface PageContent {
  /** The user's name on RetroAchievements. */
  username: string;
  sets: AchievementSet[];
  /** The players to compare with. */
  followed: string[];
  /** Those whose progress is already known. */
  friends: Friend[];
  /** Asked for the others, once the user picks them. */
  loadPlayer(username: string): Promise<AchievementSet[]>;
}

export interface AchievementsPage {
  /** Shows the user's own achievements, or those of a player they follow. */
  open(appId: number, content: PageContent, player?: string): void;
  disconnect(): void;
}

/** Null, with one warning, if Steam's page cannot be used. */
export function connectAchievementsPage(report: ReportProblem): AchievementsPage | null {
  const cache: QueryCache | undefined = findVar((value) => has(value, "getQueryCache", "setQueryData"));
  const urls: AssetUrls | undefined = findVar((value) => has(value, "BuildCachedAchievementIconURL"));
  if (!cache || !urls) {
    report("Could not find what Steam's achievements page is built from.");
    return null;
  }

  /** The achievements of each player by set, for each filled app. The player's name here is their number, or ME. */
  const filled = new Map<
    number,
    Pick<PageContent, "username" | "sets" | "followed"> & { players: Map<string, AchievementSet[]> }
  >();
  const accountIds = new Map<string, number>();
  // Steam puts its own address before every icon. Ours already have a full one.
  const patch: Patch = replacePatch(Object.getPrototypeOf(urls), "BuildCachedAchievementIconURL", ([, icon]) =>
    icon.startsWith("https://") ? icon : callOriginal,
  );

  function accountIdOf(username: string): number {
    const accountId = accountIds.get(username) ?? FIRST_ACCOUNT_ID + accountIds.size;
    accountIds.set(username, accountId);
    return accountId;
  }

  /** Marks missable achievements and what the player on the page unlocked in hardcore mode, and shows RA's pictures. */
  function styleFor(appId: string, player: string, username: string, followed: number, missable: boolean): string {
    const avatars = [...accountIds].map(
      ([name, accountId]) => `img[src*="${AVATAR}${accountId},"] { ${pictureOf(name)} }`,
    );
    // Steam shows the user's own Steam profile. It is used in all of Steam, so it is only covered here. The other
    // avatars in these places are all marked as a followed player's.
    const summary = `a[href*="/achievements/${appId}"]`;
    const myAvatar = `img[src*="/avatars."]:not([src*="${AVATAR}"])`;
    const myName = `${summary}:has(${myAvatar}) span > span`;
    const icon = `img[src*="${HARDCORE}"][src*=",${player},"]`;
    return [
      `${icon} { ${hardcoreFrame} }`,
      `${titleOf(icon)}::after { content: "HARDCORE"; ${hardcoreLabel} }`,
      ...(missable ? [`${titleOf(`img[src$="${MISSABLE}"]`)}::after { content: "MISSABLE"; ${missableLabel} }`] : []),
      // Steam calls everyone in the list a friend who plays the game.
      `${FRIENDS_COUNT} { pointer-events: none; }`,
      `${FRIENDS_COUNT}, ${FRIENDS_COUNT} > span { ${HIDDEN_TEXT} }`,
      `${FRIENDS_COUNT} > span::after { content: "${count(followed, "player")}"; ${SHOWN_TEXT} }`,
      `${FRIENDS_COUNT}::after { content: " you follow"; ${SHOWN_TEXT} white-space: pre; }`,
      `:is(${summary}, [data-tableindex]) ${myAvatar} { ${pictureOf(username)} }`,
      `${myName} { ${HIDDEN_TEXT} }`,
      `${myName}::after { content: "${username}"; ${SHOWN_TEXT} }`,
      ...avatars,
    ].join("\n");
  }

  // Not a patch of the page's route: Decky cannot patch routes that are drawn by a function, and breaks them.
  routerHook.addGlobalComponent(STYLE, () => {
    const path = useSyncExternalStore(watchPath, currentPath);
    const [, appId, friend = ME] = PAGE.exec(path) ?? [];
    const app = filled.get(Number(appId));
    const { missable } = useSettings();
    useEffect(() => {
      if (app) putPercentages(Number(appId), friend);
    }, [app, appId, friend]);
    return app ? <style>{styleFor(appId, friend, app.username, app.followed.length, missable)}</style> : null;
  });

  /**
   * Makes an entry ours. Steam's page sets the options of each entry it shows. They would make Steam save the entry on
   * disk, forget it after five minutes, and ask Valve for one that is missing. `load` is asked instead of Valve, and
   * only once, as RetroAchievements limits requests.
   */
  function hold(key: unknown[], load?: () => Promise<unknown>) {
    const ours: QueryOptions = { gcTime: Number.POSITIVE_INFINITY, persister: undefined, meta: undefined };
    if (load) Object.assign(ours, { queryFn: load, retry: false });
    const query = cache?.getQueryCache().build(cache, { ...ours, queryKey: key });
    if (!query) return;
    const { setOptions } = Object.getPrototypeOf(query) as Query;
    query.setOptions = (options) => setOptions.call(query, { ...options, ...ours });
    query.setOptions();
  }

  function put(key: unknown[], data: object) {
    hold(key);
    // From the future, so Steam does not replace it with Valve's empty answer for a non-Steam game.
    cache?.setQueryData(key, data, { updatedAt: Date.now() + AHEAD_MS });
  }

  function putSets(appId: number) {
    const { sets, players } = filled.get(appId) ?? { sets: [], players: new Map() };
    const owners = hardcoreOwners(players);
    put(["achievements", appId, "schema_v2"], {
      appid: appId,
      language: "english",
      schema_hash: 1,
      schema_version: 1,
      groups: sets.map((set, index) => ({
        id: index, // Steam calls group 0 "Base Game"
        name: set.name,
        order: index,
        archived: false,
        ispublic: true,
        developeronly: false,
        dlcappid: 0,
        achievements: set.achievements.map((item) => ({
          internal_key: item.id,
          api_name: String(item.id),
          name: item.title,
          description: item.description,
          hidden: false,
          archived: false,
          icon_achieved: `${item.badge}${HARDCORE}${owners.get(item.id)?.join(",") ?? ""},`,
          icon_unachieved: item.lockedBadge + (item.type === "missable" ? MISSABLE : ""),
          groupid: index,
        })),
      })),
    });
  }

  /** Steam has one percentage for each achievement, so it is the one that fits the player whose page is open. */
  function putPercentages(appId: number, player: string) {
    const { sets = [], players } = filled.get(appId) ?? {};
    const rates = new Map(sets.flatMap((set) => set.achievements).map((item) => [item.id, item.rate]));
    for (const item of players?.get(player)?.flatMap((set) => set.achievements) ?? []) {
      rates.set(item.id, shownRate(item));
    }
    put(["achievements", appId, "globalpercentages"], { percentages: Object.fromEntries(rates) });
  }

  function fill(appId: number, { username: ownName, sets, followed, friends, loadPlayer }: PageContent) {
    const ownId = App.m_CurrentUser.strSteamID;
    // Players who were loaded earlier are still in Steam's cache, so they stay here too.
    const players = filled.get(appId)?.players ?? new Map<string, AchievementSet[]>();
    filled.set(appId, { username: ownName, sets, followed, players });
    players.set(ME, sets);

    const known = new Map(friends.map((friend) => [friend.username, friend.sets]));
    const followedIds = followed.map((username) => {
      const accountId = accountIdOf(username);
      const steamId = steamIdOf(accountId);
      const avatar = `${STEAM_DEFAULT_AVATAR}.jpg${AVATAR}${accountId},`;
      const publicData = { steamid: steamId, persona_name: username, sha_digest_avatar: avatar };
      put(["PlayerLinkDetails", steamId], { public_data: publicData });

      const key = ["achievements", appId, "user_achievements", steamId];
      const unlocked = known.get(username);
      if (unlocked) {
        players.set(String(accountId), unlocked);
        put(key, userAchievements(appId, steamId, sets, unlocked));
      } else {
        hold(key, async () => {
          const loaded = await loadPlayer(username);
          if (!filled.has(appId)) throw new Error("The plugin was unloaded.");
          players.set(String(accountId), loaded);
          putSets(appId);
          const [, , shown = ME] = PAGE.exec(currentPath()) ?? [];
          putPercentages(appId, shown);
          return userAchievements(appId, steamId, sets, loaded);
        });
      }
      return steamId;
    });
    put(["FriendsGameplayInfo", ownId, appId, true], {
      your_info: { steamid: ownId, owned: true },
      played_ever: followedIds.map((steamid) => ({ steamid })),
    });
    put(["achievements", appId, "user_achievements", ownId], userAchievements(appId, ownId, sets, sets));
    putSets(appId);
    putPercentages(appId, ME);
  }

  return {
    open(appId, content, player) {
      try {
        fill(appId, content);
        const whose = player && content.followed.includes(player) ? `friend/${accountIdOf(player)}` : "my";
        Navigation.Navigate(`/library/app/${appId}/achievements/${whose}/individual`);
      } catch (error) {
        report("Could not open the achievements page.", error);
      }
    },
    disconnect() {
      patch.unpatch();
      routerHook.removeGlobalComponent(STYLE);
      for (const appId of filled.keys()) {
        cache.removeQueries({ queryKey: ["achievements", appId] });
        cache.removeQueries({ queryKey: ["FriendsGameplayInfo", App.m_CurrentUser.strSteamID, appId] });
      }
      filled.clear();
      for (const id of accountIds.values()) cache.removeQueries({ queryKey: ["PlayerLinkDetails", steamIdOf(id)] });
    },
  };
}

/** A style that shows a player's RetroAchievements picture in place of an image. */
const pictureOf = (username: string) =>
  `content: url("https://media.retroachievements.org/UserPic/${encodeURIComponent(username)}.png");`;

/** What a player unlocked, the way Steam keeps it. */
function userAchievements(appId: number, steamId: string, sets: AchievementSet[], playerSets: AchievementSet[]) {
  const unlocked = playerSets.map((set) => set.achievements.filter((item) => item.unlocked));
  return {
    appid: appId,
    steamid: steamId,
    schema_hash: 1,
    achievements: Object.fromEntries(
      unlocked.flat().map((item) => [item.id, { internal_key: item.id, unlocked: true, unlock_time: item.unlocked }]),
    ),
    groups: Object.fromEntries(
      sets.map(({ id, achievements }, index) => {
        const total = unlocked[playerSets.findIndex((set) => set.id === id)]?.length ?? 0;
        const group = { groupid: index, is_achievable: true, completed_achievements: total };
        return [index, { ...group, is_completed: total > 0 && total === achievements.length }];
      }),
    ),
  };
}

/** Which players unlocked each achievement in hardcore mode. */
function hardcoreOwners(players: Map<string, AchievementSet[]>) {
  const owners = new Map<Achievement["id"], string[]>();
  for (const [player, sets] of players) {
    for (const item of sets.flatMap((set) => set.achievements)) {
      if (isHardcore(item)) owners.set(item.id, [...(owners.get(item.id) ?? []), player]);
    }
  }
  return owners;
}
