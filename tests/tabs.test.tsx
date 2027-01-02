import { Navigation } from "@decky/ui";
import { act, type ReactElement, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { accountChanged } from "../src/account";
import type { Achievement, Details, GameStatus } from "../src/backend";
import { changeSettings } from "../src/settings";
import type { AppOverview } from "../src/steam/gamePage";
import { findScreenshots } from "../src/steam/screenshots";
import { ActivityTab } from "../src/tabs/ActivityTab";
import { CommunityTab } from "../src/tabs/CommunityTab";
import { GameInfoTab } from "../src/tabs/GameInfoTab";
import { YourStuffTab } from "../src/tabs/YourStuffTab";

const backend = vi.hoisted(() => ({
  identify: (_command: string): Promise<unknown> => Promise.resolve(),
  saved: {} as Record<string, unknown>,
  load: (_part: string): Promise<unknown> => Promise.resolve(),
}));

vi.mock("@decky/api", () => ({
  callable:
    (method: string) =>
    async (argument: string): Promise<unknown> => {
      if (method === "identify") return backend.identify(argument);
      if (method === "saved_details") return backend.saved[argument] ?? null;
      return method === "load_details" ? backend.load(argument) : undefined;
    },
}));
const steam = vi.hoisted(() => ({
  push: vi.fn(),
  screenshots: [] as { strGameID: string; hHandle: number; nCreated: number; strUrl: string }[],
  onScreenshot: new Set<() => void>(),
}));
/** Stands in for what Steam draws its highlight in. It is found by what its code mentions. */
const steamsLayer = vi.hoisted(() => ({ children }: { children?: ReactNode }) => {
  void { "OnForceMeasureFocusRing:": 0, "disableFocusRing:": 0 };
  return (
    <>
      <hr />
      {children}
    </>
  );
});

vi.mock("@decky/ui", () => ({
  findVar: (matches: (value: unknown) => boolean) => [() => {}, steamsLayer].find(matches),
  Spinner: () => <progress />,
  Focusable: ({ children, onActivate, onGamepadFocus, className }: Record<string, never>) => (
    // biome-ignore lint/a11y: a stand-in
    <div className={className} onClick={onActivate} onMouseOver={onGamepadFocus}>
      {children}
    </div>
  ),
  DialogButton: ({ children, onClick }: { children: ReactNode; onClick(): void }) => (
    <button type="button" onClick={onClick}>
      {children}
    </button>
  ),
  Navigation: { NavigateToExternalWeb: vi.fn() },
  Router: {
    WindowStore: {
      GamepadUIMainWindowInstance: {
        m_history: { location: { pathname: "/" }, listen: () => () => {}, push: steam.push },
      },
    },
  },
}));

const file = "game.nes";
const game = { id: 7, title: "Homebrew Deluxe", system: "NES", systemId: 7, achievements: 3, points: 30 };
const matched: GameStatus = { state: "matched", file, game };
const CUT_ID = 1;
const shortcut = { appId: 0x80000000 + CUT_ID, name: "My shortcut" };
const GAME_ID = "9223372041183330304";
const DAY = 24 * 60 * 60;
const NOON = Date.UTC(2020, 5, 15, 12) / 1000;

const achievement = (id: number, more: Partial<Achievement> = {}): Achievement => ({
  id,
  title: `Title ${id}`,
  description: `Description ${id}`,
  points: 10,
  type: null,
  badge: `https://media/${id}.png`,
  lockedBadge: `https://media/${id}_lock.png`,
  rate: 50,
  hardcoreRate: 25,
  unlocked: null,
  hardcore: false,
  ...more,
});

const details = (): Details => ({
  progress: {
    username: "Player",
    boxArt: null,
    screenshots: [null, "https://media/shot.png"],
    developer: "Dev",
    publisher: null,
    genre: "Puzzle",
    released: 631152000, // 1 January 1990 in UTC, still 1989 in America
    releasedPrecision: "year",
    players: 1234,
    playtime: 5400,
    lastPlayed: NOON,
    award: null,
    forumTopic: 9,
    sets: [
      {
        id: 7,
        name: null,
        achievements: [
          achievement(1, { unlocked: NOON }),
          achievement(2, { unlocked: NOON + DAY, hardcore: true }),
          achievement(3, { points: 1 }),
        ],
      },
    ],
  },
  friends: { followed: [], played: [], friends: [] },
  community: { comments: [], totalComments: 0, latestMasters: [], highScores: [], leaderboards: [] },
  times: { beat: 3600, master: null },
});

/** Stands in for Steam's own Your Stuff tab, which draws the sections that it is told to. */
const SteamTab = ({ overview, setSections }: { overview: { gameid: string }; setSections: Set<string> }) =>
  [...setSections].map((section) => <p key={section}>{`${section} ${overview.gameid}`}</p>);
const SteamPage = (_props: { overview: AppOverview }) => null;
const unregister = vi.fn();
let answers: boolean;
let devices: string[];
type Lifetime = { unAppID: number; bRunning: boolean };
const lifetimeListeners = new Set<(change: Lifetime) => void>();
const gameClosed = (change: Lifetime) => {
  for (const listener of lifetimeListeners) listener(change);
};
let root: Root;
let page: HTMLElement;

/** Long enough for the tabs to start loading. */
const settle = () => vi.advanceTimersByTimeAsync(1000);
async function open(tab: ReactElement) {
  await act(async () => root.render(tab));
  await act(settle);
}
const text = () => {
  const copy = page.cloneNode(true) as HTMLElement;
  for (const style of copy.querySelectorAll("style")) style.remove();
  return copy.textContent ?? "";
};
const answerWith = (all: Details) => {
  backend.load = vi.fn(async (part) => ({ data: all[part as keyof Details] }));
};
const press = (label: string) =>
  act(async () => [...page.querySelectorAll("button")].find((button) => button.textContent === label)?.click());

beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.spyOn(console, "warn").mockImplementation(() => {});
  answers = true;
  steam.screenshots = [];
  steam.push.mockReset();
  unregister.mockReset();
  devices = ["0"];
  vi.stubGlobal("appStore", {
    allApps: [],
    GetAppOverviewByAppID: (id: number) =>
      id === CUT_ID ? null : { per_client_data: devices.map((clientid) => ({ clientid })), GetGameID: () => GAME_ID },
  });
  vi.stubGlobal("SteamClient", {
    Apps: {
      RegisterForAppDetails(appId: number, callback: (details: object) => void) {
        if (answers) callback({ strShortcutExe: '"/emu"', strShortcutLaunchOptions: `"/roms/${appId}.nes"` });
        return { unregister };
      },
    },
    GameSessions: {
      RegisterForAppLifetimeNotifications(callback: typeof gameClosed) {
        lifetimeListeners.add(callback);
        return { unregister: () => lifetimeListeners.delete(callback) };
      },
      RegisterForScreenshotNotification(callback: () => void) {
        steam.onScreenshot.add(callback);
        return { unregister: () => steam.onScreenshot.delete(callback) };
      },
    },
    Screenshots: {
      GetAllAppsLocalScreenshotsCount: async () => steam.screenshots.length,
      GetAllAppsLocalScreenshotsRange: async (from: number, to: number) => steam.screenshots.slice(from, to + 1),
    },
  });
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
  accountChanged(); // forgets what earlier tests were told
  backend.identify = async () => matched;
  backend.saved = {};
  answerWith(details());
  page = document.createElement("div");
  root = createRoot(page);
});

afterEach(() => {
  act(() => root.unmount());
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

test.each<[string, GameStatus, string[]]>([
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
])("Activity explains the state: %s", async (_name, status, texts) => {
  const empty = details();
  empty.progress.sets[0].achievements = [];
  answerWith(empty);
  backend.identify = vi.fn(async () => status);
  await open(<ActivityTab {...shortcut} page={null} />);
  for (const expected of texts) expect(text()).toContain(expected);
  expect(backend.identify).toHaveBeenCalledExactlyOnceWith('"/emu" "/roms/2147483649.nes"');
  expect(unregister).toHaveBeenCalledOnce();
});

test("Activity says so when only another device has the game", async () => {
  devices = ["123"];
  backend.identify = vi.fn();
  await open(<ActivityTab {...shortcut} page={null} />);
  expect(text()).toContain("another device");
  expect(backend.identify).not.toHaveBeenCalled();
});

test("the other tabs stay as Steam made them when there is no matching game", async () => {
  backend.identify = async () => ({ state: "not-a-rom" });
  await open(
    <>
      <YourStuffTab {...shortcut} page={null} />
      <CommunityTab {...shortcut} />
      <GameInfoTab {...shortcut}>Steam's text</GameInfoTab>
    </>,
  );
  expect(page.innerHTML).toBe("Steam's text");
});

test("Activity lists unlocks by day and player, newest first", async () => {
  const all = details();
  all.friends = {
    followed: ["Friend"],
    played: ["Friend"],
    friends: [
      {
        username: "Friend",
        playtime: null,
        sets: [{ id: 7, name: null, achievements: [achievement(3, { unlocked: NOON + 60 })] }],
      },
    ],
  };
  answerWith(all);
  await open(<ActivityTab {...shortcut} page={null} />);
  expect(text()).toMatch(
    /Jun 16, 2020Player achieved.*Title 2.*Jun 15, 2020Friend achieved.*Title 3.*Player achieved.*Title 1/,
  );
  expect(text().match(/Jun 15, 2020/g)).toHaveLength(1);
});

test("Activity sums up what the player unlocked in the last three days", async () => {
  const steamPage = { open: vi.fn(), disconnect() {} };
  const now = Date.now() / 1000;
  const all = details();
  all.progress.sets = [
    { id: 7, name: null, achievements: [1, 2, 4].map((days) => achievement(days, { unlocked: now - days * DAY })) },
    { id: 8, name: "Bonus", achievements: [achievement(5, { unlocked: now, hardcore: true }), achievement(6)] },
  ];
  answerWith(all);
  await open(<ActivityTab {...shortcut} page={steamPage} />);
  const cards = [...page.querySelectorAll(".emu-ra-recent > div")] as HTMLElement[];
  expect(cards.map((card) => card.textContent)).toEqual([
    "TodayTitle 5 HARDCOREDescription 525.0% of players have this achievement",
    "YesterdayTitle 1 Description 150.0% of players have this achievement",
    expect.stringMatching(/\d+Title 2 /),
  ]);
  expect(text()).toMatch(/^Post-Game Summary/);
  await act(async () => (cards[1].querySelector(".emu-ra-unlock") as HTMLElement).click());
  expect(steamPage.open).toHaveBeenCalledExactlyOnceWith(shortcut.appId, expect.anything(), undefined);
});

const shot = (strGameID: string, hHandle: number, nCreated: number) => ({
  strGameID,
  hHandle,
  nCreated,
  strUrl: `${hHandle}.jpg`,
});

test("Activity puts new screenshots in the summary, also those under the cut id", async () => {
  const now = Date.now() / 1000;
  const all = details();
  all.progress.sets[0].achievements = [achievement(1, { unlocked: now - 20 })];
  answerWith(all);
  steam.screenshots = [
    shot(GAME_ID, 1, now - 30),
    shot(String(CUT_ID), 2, now - 10),
    shot("620", 3, now),
    shot(String(CUT_ID), 4, now - 4 * DAY),
  ];
  await open(<ActivityTab {...shortcut} page={null} />);
  const pictures = () => [...page.querySelectorAll<HTMLImageElement>(".emu-ra-recent img")].map(({ src }) => src);
  const expected = ["https://steamloopback.host/2.jpg", "https://media/1.png", "https://steamloopback.host/1.jpg"];
  expect(pictures()).toEqual(expected);
  expect(page.querySelectorAll(".emu-ra-recent-other")).toHaveLength(2);

  (page.querySelector(".emu-ra-recent-shot") as HTMLElement).click();
  expect(steam.push).toHaveBeenCalledExactlyOnceWith("/media/item/screenshot/1_2", {
    item: { type: "screenshot", id: "1_2" },
  });

  steam.screenshots.push(shot(String(CUT_ID), 5, now));
  await act(async () => {
    for (const listener of steam.onScreenshot) listener();
  });
  expect(pictures()).toEqual(["https://steamloopback.host/5.jpg", ...expected]);
  act(() => root.render(null));
  expect(steam.onScreenshot.size).toBe(0);
});

test("Steam's Media section looks under the id that has the screenshots, and the other sections do not", async () => {
  const overview = { appid: shortcut.appId, gameid: GAME_ID, display_name: "My shortcut", BIsShortcut: () => true };
  const sections = new Set(["nonsteam", "notes", "screenshots"]);
  const tab = () => findScreenshots(<SteamTab overview={overview} setSections={sections} />);
  const shown = () => [...page.querySelectorAll("p")].map(({ textContent }) => textContent);
  const others = [`nonsteam ${GAME_ID}`, `notes ${GAME_ID}`];

  const SetShortcutOverride = vi.fn();
  vi.stubGlobal("screenshotStore", { SetShortcutOverride });

  await open(tab());
  expect(SetShortcutOverride).toHaveBeenCalledExactlyOnceWith(0, shortcut.appId);
  expect(shown()).toEqual([`screenshots ${GAME_ID}`, ...others]);
  steam.screenshots = [shot(String(CUT_ID), 1, NOON)];
  await act(async () => {
    for (const listener of steam.onScreenshot) listener();
  });
  expect(shown()).toEqual([`screenshots ${CUT_ID}`, ...others]);
  expect(overview.gameid).toBe(GAME_ID);
});

test("Steam's Your Stuff tab stays as it is without a Media section", () => {
  const content = <SteamPage overview={{ appid: 1, display_name: "", BIsShortcut: () => true }} />;
  expect(findScreenshots(content)).toBe(content);
});

test("Activity has no summary when nothing was unlocked lately", async () => {
  await open(<ActivityTab {...shortcut} page={null} />);
  expect(text()).toContain("Player achieved");
  expect(text()).not.toContain("Post-Game Summary");
});

test("Activity shows seven achievements of a day, and opens the page of the player who has them", async () => {
  const steamPage = { open: vi.fn(), disconnect() {} };
  const all = details();
  const unlocked = Array.from({ length: 9 }, (_, index) => achievement(index + 1, { unlocked: NOON - index }));
  all.friends = {
    followed: ["Friend"],
    played: ["Friend"],
    friends: [{ username: "Friend", playtime: null, sets: [{ id: 7, name: null, achievements: unlocked }] }],
  };
  all.progress.sets[0].achievements = [achievement(1, { unlocked: NOON + DAY })];
  answerWith(all);
  await open(<ActivityTab {...shortcut} page={steamPage} />);
  const rows = [...page.querySelectorAll(".emu-ra-unlocks")].map(
    (row) => [...row.querySelectorAll(":scope > .emu-ra-unlock")] as HTMLElement[],
  );
  expect(rows.map((row) => row.length)).toEqual([1, 8]);
  expect(rows[1][7].textContent).toBe("+2...and 2 more achievementsView all of Friend's achievements");

  await act(async () => rows[0][0].click());
  expect(steamPage.open).toHaveBeenLastCalledWith(
    shortcut.appId,
    expect.objectContaining({ username: "Player" }),
    undefined,
  );
  await act(async () => rows[1][7].click());
  expect(steamPage.open).toHaveBeenLastCalledWith(
    shortcut.appId,
    expect.objectContaining({ username: "Player" }),
    "Friend",
  );
});

test("Activity shows who unlocked something in the last two weeks, with their time in the game", async () => {
  const now = Date.now() / 1000;
  const friend = (username: string, playtime: number | null, days: number) => ({
    username,
    playtime,
    sets: [{ id: 7, name: null, achievements: [achievement(1, { unlocked: now - days * DAY })] }],
  });
  const all = details();
  const played = ["Old", "Untimed", "Latest", "Unknown"];
  const friends = [friend("Old", 60, 20), friend("Untimed", null, 1), friend("Latest", 16_560, 0)];
  all.friends = { followed: played, played, friends };
  answerWith(all);
  await open(<ActivityTab {...shortcut} page={null} />);
  expect(text()).toMatch(
    /^Friends2 friends have played recentlyLatest4\.6 hrs played · TodayUntimedYesterdayPlayed previouslyActivity/,
  );
  const pictures = [...page.querySelectorAll(".emu-ra-picture img")].map((image) => image.getAttribute("src"));
  expect(pictures.map((address) => address?.match(/(\w+)\.png/)?.[1])).toEqual(["Old", "Unknown"]);

  all.friends = { followed: ["Latest"], played: ["Latest"], friends: friends.slice(2) };
  await act(async () => gameClosed({ unAppID: shortcut.appId, bRunning: false }));
  await act(settle);
  expect(text()).toContain("1 friend has played recently");
  expect(text()).not.toContain("Played previously");
});

test("Activity shows who else played, as pictures that open their profiles", async () => {
  const all = details();
  const played = Array.from({ length: 32 }, (_, index) => `Friend${index}`);
  all.friends = { followed: played, played, friends: [] };
  answerWith(all);
  await open(<ActivityTab {...shortcut} page={null} />);
  expect(text()).toContain("FriendsPlayed previously+2Activity");
  const pictures = page.querySelectorAll(".emu-ra-picture img");
  expect(pictures).toHaveLength(30);
  await act(async () => (pictures[1].parentElement as HTMLElement).click());
  expect(Navigation.NavigateToExternalWeb).toHaveBeenCalledExactlyOnceWith(
    "https://retroachievements.org/user/Friend1",
  );
});

test("shows the last known details first, then newer ones", async () => {
  const old = details();
  old.progress.username = "Old";
  backend.saved = { progress: old.progress };
  let answer: (value: unknown) => void = () => {};
  backend.load = (part) =>
    new Promise((resolve) => {
      if (part === "progress") answer = resolve;
    });
  await open(<ActivityTab {...shortcut} page={null} />);
  expect(text()).toContain("Old achieved");
  await act(async () => answer({ data: details().progress }));
  expect(text()).toContain("Player achieved");
  expect(text()).not.toContain("Old");
});

test("every tab says that it is loading until there is something to show", async () => {
  const tabs = [
    <ActivityTab key="activity" {...shortcut} page={null} />,
    <YourStuffTab key="achievements" {...shortcut} page={null} />,
    <CommunityTab key="community" {...shortcut} />,
    <GameInfoTab key="info" {...shortcut}>
      Steam's text
    </GameInfoTab>,
  ];
  let identified: (status: GameStatus) => void = () => {};
  backend.identify = () => new Promise((resolve) => (identified = resolve));
  let load = () => {};
  const all = details();
  const ready = new Promise<void>((resolve) => (load = resolve));
  backend.load = async (part) => ready.then(() => ({ data: all[part as keyof Details] }));

  for (const tab of tabs) {
    accountChanged(); // so that nothing is remembered from the tab before
    await open(tab);
    expect(page.querySelectorAll("progress"), "while the file is read").toHaveLength(1);
    await act(async () => identified(matched));
    await act(settle);
    if (tab === tabs[0]) expect(text()).toContain("Loading achievements...");
    expect(page.querySelectorAll("progress"), "while RetroAchievements is asked").toHaveLength(1);
  }
  expect(text()).not.toContain("Steam's text");
  await act(async () => load());
  await act(settle);
  expect(page.querySelector("progress")).toBeNull();
  expect(text()).toContain("Homebrew Deluxe");
});

test("no tab keeps loading when RetroAchievements does not answer", async () => {
  backend.load = async () => ({ error: "no-answer" });
  await open(
    <>
      <ActivityTab {...shortcut} page={null} />
      <YourStuffTab {...shortcut} page={null} />
      <CommunityTab {...shortcut} />
      <GameInfoTab {...shortcut}>Steam's text</GameInfoTab>
    </>,
  );
  expect(page.querySelector("progress")).toBeNull();
  expect(text()).toContain("did not answer");
  expect(text()).toContain("Steam's text");
});

test("says when the details may be out of date", async () => {
  backend.saved = { progress: details().progress };
  backend.load = async () => ({ error: "no-answer" });
  await open(<ActivityTab {...shortcut} page={null} />);
  expect(text()).toContain("Player achieved");
  expect(text()).toContain("may not be up to date");
});

test("says the same when the backend fails", async () => {
  backend.saved = { progress: details().progress };
  backend.load = async () => {
    throw new Error("backend is gone");
  };
  await open(<ActivityTab {...shortcut} page={null} />);
  expect(text()).toContain("may not be up to date");
  expect(console.warn).toHaveBeenCalled();
});

test("loads new details when the game closes", async () => {
  const loads = () => vi.mocked(backend.load).mock.calls.filter(([part]) => part === "progress").length;
  await open(<YourStuffTab {...shortcut} page={null} />);
  expect(loads()).toBe(1);
  await act(async () => gameClosed({ unAppID: shortcut.appId, bRunning: true }));
  await act(async () => gameClosed({ unAppID: 2, bRunning: false }));
  await act(settle);
  expect(loads()).toBe(1);
  await act(async () => gameClosed({ unAppID: shortcut.appId, bRunning: false }));
  await act(settle);
  expect(loads()).toBe(2);
});

test("asks for nothing when the player moves on at once", async () => {
  await act(async () => root.render(<ActivityTab {...shortcut} page={null} />));
  await act(async () => root.render(null));
  await act(settle);
  expect(backend.load).not.toHaveBeenCalled();
});

test("Your Stuff shows progress and opens Steam's page", async () => {
  const steamPage = { open: vi.fn(), disconnect() {} };
  const all = details();
  all.friends = {
    followed: ["Friend", "Other"],
    played: ["Friend"],
    friends: [{ username: "Friend", playtime: null, sets: [] }],
  };
  answerWith(all);
  await open(<YourStuffTab {...shortcut} page={steamPage} />);
  expect(text()).toContain("You've unlocked 2/3 (67%)");
  expect(text()).toContain("20 of 21 points");
  expect(text()).toContain("Title 2"); // the latest unlock is open
  expect(text()).toContain("25.0% of players have this achievement"); // in hardcore, as it was unlocked
  expect(text()).toContain("Title 2HARDCORE");
  const marked = page.querySelectorAll("img.emu-ra-hardcore");
  expect([...marked].map((icon) => icon.getAttribute("src"))).toEqual(["https://media/2.png"]);
  expect(text()).not.toContain("Title 3");
  await press("View All Achievements");
  const content = {
    username: "Player",
    sets: all.progress.sets,
    followed: ["Friend", "Other"],
    friends: all.friends.friends,
    loadPlayer: expect.any(Function),
  };
  expect(steamPage.open).toHaveBeenCalledExactlyOnceWith(shortcut.appId, content, undefined);
});

test("Your Stuff opens the badge that has focus", async () => {
  await open(<YourStuffTab {...shortcut} page={null} />);
  const locked = page.querySelector(".emu-ra-locked .emu-ra-badge") as HTMLElement;
  await act(async () => locked.dispatchEvent(new MouseEvent("mouseover", { bubbles: true })));
  expect(text()).toContain("Title 3");
  expect(text()).toContain("50.0% of players have this achievement");
  expect(page.querySelector("button")).toBeNull();
});

test("Your Stuff shows what can be missed and how far the story is, unless the player turned that off", async () => {
  const all = details();
  all.progress.sets[0].achievements = [
    achievement(1, { type: "progression", unlocked: NOON }),
    achievement(2, { type: "win_condition" }),
    achievement(3, { type: "missable", unlocked: NOON }),
    achievement(4, { type: "missable" }),
    achievement(5),
  ];
  answerWith(all);
  await open(<YourStuffTab {...shortcut} page={null} />);
  const badges = () =>
    [...page.querySelectorAll(".emu-ra-locked")].map((row) => [
      row.querySelector(".emu-ra-label")?.textContent,
      ...[...row.querySelectorAll("img")].map((icon) => icon.getAttribute("src")?.match(/\d/)?.[0]),
    ]);
  expect(text()).toContain("Story 1/2Missable 1 left");
  expect(badges()).toEqual([
    ["Missable Achievements", "4"],
    ["Locked Achievements", "2", "5"],
  ]);
  const missable = page.querySelector(".emu-ra-locked .emu-ra-badge") as HTMLElement;
  await act(async () => missable.dispatchEvent(new MouseEvent("mouseover", { bubbles: true })));
  expect(text()).toContain("Title 4MISSABLE");
  expect(text().match(/MISSABLE/g)).toHaveLength(1);

  await act(() => changeSettings({ story: false }));
  expect(text()).not.toContain("Story");
  expect(text()).toContain("Missable 1 left");
  await act(() => changeSettings({ story: true, missable: false }));
  expect(text()).toContain("Story 1/2");
  expect(text()).not.toMatch(/missable/i);
  expect(badges()).toEqual([["Locked Achievements", "2", "4", "5"]]);
  await act(() => changeSettings({ missable: true }));
});

test("each row that scrolls to the side has Steam's highlight inside it", async () => {
  for (const tab of [
    <ActivityTab key="activity" {...shortcut} page={null} />,
    <YourStuffTab key="stuff" {...shortcut} page={null} />,
  ]) {
    await open(tab);
    const rows = [...page.querySelectorAll(".emu-ra-row")];
    expect(rows.length).toBeGreaterThan(0);
    for (const row of rows) expect(row.querySelectorAll(":scope > hr")).toHaveLength(1);
  }
});

test("Your Stuff has a card for each set", async () => {
  const all = details();
  all.progress.sets.push({ id: 8, name: "Bonus", achievements: [achievement(4)] });
  answerWith(all);
  await open(<YourStuffTab {...shortcut} page={null} />);
  expect(text()).toContain("Base Game: 2/3 (67%)");
  expect(text()).toContain("Bonus: 0/1 (0%)");
});

test("Community shows players, leaderboards and comments", async () => {
  const all = details();
  const board = (id: number, own: boolean) => ({
    id,
    title: `Board ${id}`,
    description: "",
    best: { username: "Best", score: "9", rank: 1 },
    own: own ? { username: "Player", score: "5", rank: 12 } : null,
  });
  all.community = {
    comments: [{ username: "Fan", text: "Nice", time: NOON }],
    totalComments: 30,
    latestMasters: [],
    highScores: [{ username: "Top", points: 30, time: null }],
    leaderboards: [board(1, false), board(2, false), board(3, false), board(4, false), board(5, false), board(6, true)],
  };
  answerWith(all);
  await open(<CommunityTab {...shortcut} />);
  expect(text()).toContain("Top30 points");
  expect(text()).not.toContain("Latest Masters");
  expect(text()).toMatch(/Leaderboards.*Board 6.*You are number 12.*Board 1/);
  expect(text()).toContain("Comments (30)");
  expect(text()).toContain("Nice");
  expect(text()).not.toContain("Board 5");
  await press("Show All 6");
  expect(text()).toContain("Board 5");
});

test("Game Info replaces Steam's text", async () => {
  await open(<GameInfoTab {...shortcut}>Steam's text</GameInfoTab>);
  expect(text()).not.toContain("Steam's text");
  expect(text()).toContain("Homebrew DeluxeSystem: NESDeveloper: DevGenre: PuzzleRelease Date: 1990");
  expect(text()).toContain("Usual Time to Beat: 1 hour");
  expect(text()).not.toContain("Master");
  expect(page.querySelectorAll("img")).toHaveLength(1);
});

test("checks again when the player signs in", async () => {
  backend.identify = async () => ({ state: "signed-out", file });
  await open(<ActivityTab {...shortcut} page={null} />);
  backend.identify = async () => matched;
  await act(async () => accountChanged());
  await act(settle);
  expect(text()).toContain("Player achieved");
});

test("ignores a late answer for the previous game", async () => {
  const waiting: ((status: GameStatus) => void)[] = [];
  backend.identify = () => new Promise((resolve) => waiting.push(resolve));
  await open(<ActivityTab {...shortcut} page={null} appId={1} />);
  await open(<ActivityTab {...shortcut} page={null} appId={2} />);
  await act(async () => waiting[1](matched));
  await act(async () => waiting[0]({ state: "not-a-rom" }));
  await act(settle);
  expect(text()).toContain("Player achieved");
});

test("says so when Steam does not answer", async () => {
  answers = false;
  await open(<ActivityTab {...shortcut} page={null} />);
  expect(text()).toContain("Checking");
  await act(async () => vi.advanceTimersByTime(60_000));
  expect(text()).toContain("Something went wrong");
  expect(unregister).toHaveBeenCalledOnce();
});
