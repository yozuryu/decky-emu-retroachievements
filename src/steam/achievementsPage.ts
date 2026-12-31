// Shows RetroAchievements data in Steam's own achievements page. docs/NOTES.md records how this was found.
import { callOriginal, findVar, Navigation, type Patch, replacePatch } from "@decky/ui";
import type { AchievementSet } from "../backend";
import type { ReportProblem } from "./gamePage";

/** Steam's page reads its data from this cache (TanStack Query) and asks Valve only for what is missing or old. */
interface QueryCache {
  setQueryData(key: unknown[], data: unknown, options: { updatedAt: number }): void;
  removeQueries(filter: { queryKey: unknown[] }): void;
}

interface AssetUrls {
  BuildCachedAchievementIconURL(appId: number, icon: string): string;
}

declare const App: { m_CurrentUser: { strSteamID: string } };

const YEAR_MS = 365 * 24 * 60 * 60 * 1000;

const has = (value: unknown, ...methods: string[]): boolean =>
  methods.every((method) => typeof (value as Record<string, unknown> | null)?.[method] === "function");

export interface AchievementsPage {
  open(appId: number, sets: AchievementSet[]): void;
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

  const filledApps = new Set<number>();
  // Steam puts its own address before every icon. Ours already have a full one.
  const patch: Patch = replacePatch(Object.getPrototypeOf(urls), "BuildCachedAchievementIconURL", ([, icon]) =>
    icon.startsWith("https://") ? icon : callOriginal,
  );

  function fill(appId: number, sets: AchievementSet[]) {
    const steamId = App.m_CurrentUser.strSteamID;
    const all = sets.flatMap((set) => set.achievements);
    // From the future, so Steam does not replace it with Valve's empty answer for a non-Steam game.
    const options = { updatedAt: Date.now() + YEAR_MS };
    const put = (name: string[], data: object) => cache?.setQueryData(["achievements", appId, ...name], data, options);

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
          icon_achieved: item.badge,
          icon_unachieved: item.lockedBadge,
          groupid: index,
        })),
      })),
    });
    put(["globalpercentages"], { percentages: Object.fromEntries(all.map((item) => [item.id, item.rate])) });
    put(["user_achievements", steamId], {
      appid: appId,
      steamid: steamId,
      schema_hash: 1,
      achievements: Object.fromEntries(
        all
          .filter((item) => item.unlocked)
          .map((item) => [item.id, { internal_key: item.id, unlocked: true, unlock_time: item.unlocked }]),
      ),
      groups: Object.fromEntries(
        sets.map(({ achievements }, index) => {
          const unlocked = achievements.filter((item) => item.unlocked).length;
          const group = { groupid: index, is_achievable: true, completed_achievements: unlocked };
          return [index, { ...group, is_completed: unlocked > 0 && unlocked === achievements.length }];
        }),
      ),
    });
    filledApps.add(appId);
  }

  return {
    open(appId, sets) {
      try {
        fill(appId, sets);
        Navigation.Navigate(`/library/app/${appId}/achievements/my/individual`);
      } catch (error) {
        report("Could not open the achievements page.", error);
      }
    },
    disconnect() {
      patch.unpatch();
      for (const appId of filledApps) cache.removeQueries({ queryKey: ["achievements", appId] });
    },
  };
}
