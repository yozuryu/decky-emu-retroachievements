// How Steam gives out what a non-Steam game launches. See docs/NOTES.md.

const ANSWER_MS = 5_000;

interface App {
  appid: number;
  display_name: string;
  BIsShortcut(): boolean;
  /** Not the app id. The two are only the same for Steam games. */
  GetGameID(): string;
  /** The devices that have the game. */
  per_client_data?: { clientid: string }[];
}

interface AppStore {
  allApps: App[];
  GetAppOverviewByAppID(appId: number): App | null;
}

const THIS_DEVICE = "0";
const store = () => appStore as unknown as AppStore;
const isOnlyElsewhere = (app: App | null) =>
  app?.per_client_data?.every(({ clientid }) => clientid !== THIS_DEVICE) ?? false;

/** Whether Steam shows a non-Steam game only because another device of the player has it. */
export const isOnAnotherDevice = (appId: number) => isOnlyElsewhere(store().GetAppOverviewByAppID(appId));

/** Every non-Steam game on this device, by name. */
export const listShortcuts = () =>
  [...store().allApps]
    .filter((app) => app.BIsShortcut() && !isOnlyElsewhere(app))
    .map((app) => ({ appId: app.appid, name: app.display_name }))
    .sort((a, b) => a.name.localeCompare(b.name));

/** The app id of the non-Steam game with this game id. */
export const findShortcut = (gameId: string) =>
  [...store().allApps].find((app) => app.BIsShortcut() && app.GetGameID() === gameId)?.appid;

/**
 * Gaming Mode files the screenshots of a non-Steam game under what is left of its app id: the last 24 bits, or since the
 * end of 2026 the last 30, with the top 6 of them moved up by 2.
 */
const cutIds = (appId: number) => [(((appId & 0x3f000000) << 2) | (appId & 0xffffff)) >>> 0, appId & 0xffffff];

/** The ids that a non-Steam game's screenshots may be under. Cut ids that another game has too are left out. */
export function screenshotIds(appId: number): string[] {
  const gameId = store().GetAppOverviewByAppID(appId)?.GetGameID();
  const others = [...store().allApps].filter((app) => app.appid !== appId && app.BIsShortcut());
  const isShared = (id: number) =>
    store().GetAppOverviewByAppID(id) || others.some(({ appid }) => cutIds(appid).includes(id));
  const unique = cutIds(appId).filter((id) => !isShared(id));
  return [...(gameId ? [gameId] : []), ...unique.map(String)];
}

/** The program and the launch options of a non-Steam game, as one command. */
export function getLaunchCommand(appId: number): Promise<string> {
  return new Promise((resolve, reject) => {
    const timer = window.setTimeout(() => {
      registration.unregister();
      reject(new Error("Steam did not give the shortcut's details"));
    }, ANSWER_MS);

    const registration = SteamClient.Apps.RegisterForAppDetails(appId, (details) => {
      window.clearTimeout(timer);
      // Steam may answer before `registration` is set.
      queueMicrotask(() => registration.unregister());
      resolve(`${details.strShortcutExe} ${details.strShortcutLaunchOptions}`);
    });
  });
}

/** Calls back each time the game stops running. Returns a function that stops this. */
export function onGameClosed(appId: number, onClosed: () => void): () => void {
  const registration = SteamClient.GameSessions.RegisterForAppLifetimeNotifications((change) => {
    if (change.unAppID === appId && !change.bRunning) onClosed();
  });
  return () => registration.unregister();
}
