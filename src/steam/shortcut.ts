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
