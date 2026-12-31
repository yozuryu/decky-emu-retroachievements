// Shows RetroAchievements data in Steam's own achievements page. docs/NOTES.md records how this was found.
import { routerHook } from "@decky/api";
import { callOriginal, findVar, Navigation, type Patch, replacePatch } from "@decky/ui";
import { useSyncExternalStore } from "react";
import type { Achievement, AchievementSet, Friend } from "../backend";
import { hardcoreFrame, hardcoreLabel } from "../hardcoreStyle";
import type { ReportProblem } from "./gamePage";
import { mainWindowHistory } from "./history";

/** Steam's page reads its data from this cache (TanStack Query) and asks Valve only for what is missing or old. */
interface QueryCache {
  setQueryData(key: unknown[], data: unknown, options: { updatedAt: number }): void;
  setQueryDefaults(key: unknown[], options: { gcTime?: number }): void;
  removeQueries(filter: { queryKey: unknown[] }): void;
}

interface AssetUrls {
  BuildCachedAchievementIconURL(appId: number, icon: string): string;
}

declare const App: { m_CurrentUser: { strSteamID: string } };

const YEAR_MS = 365 * 24 * 60 * 60 * 1000;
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
const ME = "me";
/** In a row of the list: what holds the icon and then the texts, of which the first is the title. */
const ROW = "[data-tableindex] > div > div:first-child";

const has = (value: unknown, ...methods: string[]): boolean =>
  methods.every((method) => typeof (value as Record<string, unknown> | null)?.[method] === "function");

const watchPath = (onChange: () => void) => mainWindowHistory()?.listen(onChange) ?? (() => {});
const currentPath = () => mainWindowHistory()?.location.pathname ?? "";

export interface AchievementsPage {
  open(appId: number, sets: AchievementSet[], friends: Friend[]): void;
  disconnect(): void;
}

/** Null, with one warning, if Steam's page cannot be used. */
export function connectAchievementsPage(report: ReportProblem): AchievementsPage | null {
  const cache: QueryCache | undefined = findVar((value) =>
    has(value, "getQueryCache", "setQueryData", "setQueryDefaults"),
  );
  const urls: AssetUrls | undefined = findVar((value) => has(value, "BuildCachedAchievementIconURL"));
  if (!cache || !urls) {
    report("Could not find what Steam's achievements page is built from.");
    return null;
  }

  const filledApps = new Set<number>();
  const accountIds = new Map<string, number>();
  // Steam puts its own address before every icon. Ours already have a full one.
  const patch: Patch = replacePatch(Object.getPrototypeOf(urls), "BuildCachedAchievementIconURL", ([, icon]) =>
    icon.startsWith("https://") ? icon : callOriginal,
  );

  function accountIdOf({ username }: Friend): number {
    const accountId = accountIds.get(username) ?? FIRST_ACCOUNT_ID + accountIds.size;
    accountIds.set(username, accountId);
    return accountId;
  }

  /** Marks what the player on the page unlocked in hardcore mode, and gives everyone their own picture. */
  function styleFor(player: string): string {
    const avatars = [...accountIds].map(([username, accountId]) => {
      const picture = `https://media.retroachievements.org/UserPic/${encodeURIComponent(username)}.png`;
      return `img[src*="${AVATAR}${accountId},"] { content: url("${picture}"); }`;
    });
    const icon = `img[src*="${HARDCORE}"][src*=",${player},"]`;
    return [
      `${icon} { ${hardcoreFrame} }`,
      `${ROW} > div:first-child:has(${icon}) + div > div:first-child::after { content: "HARDCORE"; ${hardcoreLabel} }`,
      ...avatars,
    ].join("\n");
  }

  // Not a patch of the page's route: Decky cannot patch routes that are drawn by a function, and breaks them.
  routerHook.addGlobalComponent(STYLE, () => {
    const path = useSyncExternalStore(watchPath, currentPath);
    const [, appId, friend = ME] = PAGE.exec(path) ?? [];
    return filledApps.has(Number(appId)) ? <style>{styleFor(friend)}</style> : null;
  });

  function fill(appId: number, sets: AchievementSet[], friends: Friend[]) {
    const steamId = App.m_CurrentUser.strSteamID;
    const all = sets.flatMap((set) => set.achievements);
    const players = friends.map((friend) => ({ ...friend, accountId: accountIdOf(friend) }));
    const owners = hardcoreOwners([
      { sets, name: ME },
      ...players.map(({ sets, accountId }) => ({ sets, name: accountId })),
    ]);
    // From the future, so Steam does not replace it with Valve's empty answer for a non-Steam game.
    const options = { updatedAt: Date.now() + YEAR_MS };
    const put = (name: string[], data: object) => cache?.setQueryData(["achievements", appId, ...name], data, options);
    // Steam forgets what it does not show after five minutes, such as a friend who is not compared yet.
    cache?.setQueryDefaults(["achievements", appId], { gcTime: Number.POSITIVE_INFINITY });

    put(["schema_v2"], {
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
          icon_unachieved: item.lockedBadge,
          groupid: index,
        })),
      })),
    });
    put(["globalpercentages"], { percentages: Object.fromEntries(all.map((item) => [item.id, item.rate])) });
    const putPlayer = (id: string, unlockedSets: AchievementSet[]) => {
      const unlocked = unlockedSets.map((set) => set.achievements.filter((item) => item.unlocked));
      put(["user_achievements", id], {
        appid: appId,
        steamid: id,
        schema_hash: 1,
        achievements: Object.fromEntries(
          unlocked
            .flat()
            .map((item) => [item.id, { internal_key: item.id, unlocked: true, unlock_time: item.unlocked }]),
        ),
        groups: Object.fromEntries(
          sets.map(({ id: setId, achievements }, index) => {
            const total = unlocked[unlockedSets.findIndex((set) => set.id === setId)]?.length ?? 0;
            const group = { groupid: index, is_achievable: true, completed_achievements: total };
            return [index, { ...group, is_completed: total > 0 && total === achievements.length }];
          }),
        ),
      });
    };
    putPlayer(steamId, sets);
    for (const player of players) putPlayer(steamIdOf(player.accountId), player.sets);

    for (const { username, accountId } of players) {
      const publicData = {
        steamid: steamIdOf(accountId),
        persona_name: username,
        sha_digest_avatar: `${STEAM_DEFAULT_AVATAR}.jpg${AVATAR}${accountId},`,
      };
      cache?.setQueryData(["PlayerLinkDetails", publicData.steamid], { public_data: publicData }, options);
    }
    const playedEver = players.map(({ accountId }) => ({ steamid: steamIdOf(accountId) }));
    const friendsWhoPlay = { your_info: { steamid: steamId, owned: true }, played_ever: playedEver };
    cache?.setQueryData(["FriendsGameplayInfo", steamId, appId, true], friendsWhoPlay, options);
    filledApps.add(appId);
  }

  return {
    open(appId, sets, friends) {
      try {
        fill(appId, sets, friends);
        Navigation.Navigate(`/library/app/${appId}/achievements/my/individual`);
      } catch (error) {
        report("Could not open the achievements page.", error);
      }
    },
    disconnect() {
      patch.unpatch();
      routerHook.removeGlobalComponent(STYLE);
      for (const appId of filledApps) {
        cache.setQueryDefaults(["achievements", appId], {});
        cache.removeQueries({ queryKey: ["achievements", appId] });
        cache.removeQueries({ queryKey: ["FriendsGameplayInfo", App.m_CurrentUser.strSteamID, appId] });
      }
      for (const id of accountIds.values()) cache.removeQueries({ queryKey: ["PlayerLinkDetails", steamIdOf(id)] });
    },
  };
}

/** Which players unlocked each achievement in hardcore mode. */
function hardcoreOwners(players: { sets: AchievementSet[]; name: string | number }[]) {
  const owners = new Map<Achievement["id"], (string | number)[]>();
  for (const { sets, name } of players) {
    for (const { id, unlocked, hardcore } of sets.flatMap((set) => set.achievements)) {
      if (unlocked && hardcore) owners.set(id, [...(owners.get(id) ?? []), name]);
    }
  }
  return owners;
}
