import { act, type ChangeEventHandler, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { useAccountVersion } from "../src/account";
import type { GameStatus, Settings } from "../src/backend";
import { GamesPage } from "../src/panel/GamesPage";
import { Panel } from "../src/panel/Panel";
import { forgetScan } from "../src/scan";
import { loadSettings } from "../src/settings";

const backend = vi.hoisted(() => ({ calls: {} as Record<string, (...args: unknown[]) => Promise<unknown>> }));
const steam = vi.hoisted(() => ({
  shortcuts: [] as { appId: number; name: string }[],
  navigate: vi.fn(),
  toast: vi.fn<(toast: { title: string; body: string; onClick(): void }) => void>(),
}));

vi.mock("../src/steam/shortcut", () => ({
  listShortcuts: () => steam.shortcuts,
  getLaunchCommand: async (appId: number) => `command ${appId}`,
}));
vi.mock("../src/tabs/parts", () => ({ openSite: vi.fn() }));

vi.mock("@decky/api", () => ({
  callable:
    (method: string) =>
    (...args: unknown[]) =>
      backend.calls[method](...args),
  toaster: { toast: steam.toast },
}));

vi.mock("@decky/ui", () => {
  const Group = ({ children }: { children?: ReactNode }) => <div>{children}</div>;
  return {
    findVar: () => undefined,
    PanelSection: Group,
    Spinner: () => <progress />,
    Navigation: { CloseSideMenus: vi.fn(), Navigate: steam.navigate },
    Focusable: ({ children, onActivate }: { children?: ReactNode; onActivate?(): void }) =>
      onActivate ? (
        <button type="button" onClick={onActivate}>
          {children}
        </button>
      ) : (
        <div>{children}</div>
      ),
    SidebarNavigation: ({ pages }: { pages: { route: string; title: string; content: ReactNode }[] }) => {
      if (!pages.length) throw new Error("Steam's crashes without pages.");
      return pages.map(({ route, title, content }) => (
        <section key={route} title={title} id={route}>
          {content}
        </section>
      ));
    },
    DialogButton: ({ children, ...props }: { children: ReactNode; disabled: boolean; onClick(): void }) => (
      <button type="button" {...props}>
        {children}
      </button>
    ),
    ToggleField: ({ label, checked, onChange }: ToggleFieldProps) => (
      <button type="button" aria-pressed={checked} onClick={() => onChange(!checked)}>
        {label}
      </button>
    ),
    // Like Steam's: `type` reaches the input, `bIsPassword` does nothing.
    TextField: ({ type = "text", value, onChange, inlineControls }: TextFieldProps) => (
      <>
        <input type={type} value={value} onChange={onChange} />
        {inlineControls}
      </>
    ),
  };
});

interface TextFieldProps {
  type?: string;
  value: string;
  onChange: ChangeEventHandler<HTMLInputElement>;
  inlineControls?: ReactNode;
}

interface ToggleFieldProps {
  label: string;
  checked: boolean;
  onChange(checked: boolean): void;
}

const KEY = "secret-key";
const FIRST_SETTINGS: Settings = {
  missable: true,
  story: true,
  launch: true,
  badge: true,
  badgeStyle: "fold",
  badgeCorner: "bottom-left",
  badgeEdge: "bottom",
  badgeName: "long",
};
const Version = () => <i>{useAccountVersion()}</i>;

let root: Root;
let page: HTMLElement;

const open = () =>
  act(async () =>
    root.render(
      <>
        <Panel />
        <Version />
      </>,
    ),
  );
const button = (text: string) =>
  [...page.querySelectorAll("button")].find((found) => found.textContent?.startsWith(text)) as HTMLButtonElement;
const version = () => Number(page.querySelector("i")?.textContent);
const press = (text: string) => act(async () => button(text).click());

async function type(field: "text" | "password", value: string) {
  const input = page.querySelector(`input[type=${field}]`) as HTMLInputElement;
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set?.call(input, value);
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });
}

async function submit() {
  await type("text", "player");
  await type("password", KEY);
  await press("Sign In");
}

beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  backend.calls = {
    get_username: vi.fn(async () => null),
    sign_in: vi.fn(async () => ({ username: "Player" })),
    sign_out: vi.fn(async () => undefined),
    log_warning: vi.fn(async () => undefined),
    check_for_update: vi.fn(async () => ({ current: "1.2.3", update: null, failed: false })),
    is_waiting: vi.fn(async () => false),
    saved_scan: vi.fn(async () => null),
    save_scan: vi.fn(async () => 1_800_000_000),
    saved_data: vi.fn(async () => ({ hashes: 3, lists: 2, bytes: 480_000 })),
    clear_saved_data: vi.fn(async () => undefined),
  };
  steam.shortcuts = [];
  steam.navigate.mockClear();
  steam.toast.mockClear();
  forgetScan();
  page = document.body.appendChild(document.createElement("div"));
  root = createRoot(page);
});

afterEach(() => {
  act(() => root.unmount());
  page.remove();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

test("signs in, then out, and tells open game pages each time", async () => {
  await open();
  expect(button("Sign In").disabled).toBe(true);
  const before = version();

  await submit();
  expect(page.textContent).toContain("Player");
  expect(page.querySelector("input")).toBeNull();
  expect(version()).toBe(before + 1);

  await press("Sign Out");
  expect(backend.calls.sign_out).toHaveBeenCalledOnce();
  expect(page.querySelector<HTMLInputElement>("input[type=password]")?.value).toBe("");
  expect(version()).toBe(before + 2);
});

test("keeps what the player wants to see on game pages", async () => {
  backend.calls.get_settings = vi.fn(async () => ({ missable: false, story: true }));
  backend.calls.save_settings = vi.fn(async () => undefined);
  await open();
  expect(button("Missable")).toBeUndefined(); // there is nothing to show yet
  await submit();
  await act(loadSettings);
  const shown = () => ["Missable", "Story"].map((name) => button(name).getAttribute("aria-pressed"));
  expect(shown()).toEqual(["false", "true"]);

  await press("Story");
  expect(shown()).toEqual(["false", "false"]);
  expect(backend.calls.save_settings).toHaveBeenLastCalledWith(
    expect.objectContaining({ missable: false, story: false }),
  );

  backend.calls.save_settings = vi.fn(async () => {
    throw new Error("disk is full");
  });
  vi.spyOn(console, "warn").mockImplementation(() => {});
  await press("Missable");
  expect(shown()).toEqual(["true", "false"]); // until the plugin loads again
  expect(backend.calls.log_warning).toHaveBeenCalledOnce();
});

test("offers the launch screen and the console badge without an account", async () => {
  backend.calls.get_settings = vi.fn(async () => FIRST_SETTINGS);
  backend.calls.save_settings = vi.fn(async () => undefined);
  await act(loadSettings);
  await open();
  const saved = () => vi.mocked(backend.calls.save_settings).mock.lastCall?.[0];
  await press("Launch Screen");
  expect(saved()).toEqual({ ...FIRST_SETTINGS, launch: false });

  expect(button("Position").textContent).toBe("PositionBottom Left");
  await press("Style");
  expect(button("Style").textContent).toBe("StyleSpine");
  expect(page.textContent).toContain("PlayStation 2"); // on the example
  await press("Position");
  expect(saved()).toMatchObject({ badgeStyle: "spine", badgeEdge: "left", badgeCorner: "bottom-left" });
  await press("Console Name");
  expect(saved()).toMatchObject({ badgeName: "short" });
  expect(page.textContent).toContain("PS2");
  await press("Style");
  expect(button("Console Name")).toBeUndefined(); // only a spine has it
  await press("Style");
  expect(button("Style").textContent).toBe("StyleFold");
  for (const place of ["Top Left", "Top Right", "Bottom Right", "Bottom Left"]) {
    await press("Position");
    expect(button("Position").textContent).toBe(`Position${place}`);
  }

  await press("Console Badge");
  expect(saved()).toMatchObject({ badge: false, badgeStyle: "fold" });
  expect(button("Style")).toBeUndefined();
});

test("sends the key in a form that does not show when it is printed", async () => {
  await open();
  await submit();
  const args = vi.mocked(backend.calls.sign_in).mock.calls[0];
  expect(JSON.stringify(args)).toBe(JSON.stringify(["player", KEY]));
  expect(String(args)).toBe("player,[object Object]");
});

test("hides the key until the player asks to see it", async () => {
  await open();
  await type("password", KEY);
  const field = page.querySelector("input[type=password]") as HTMLInputElement;
  const eye = page.querySelector("[aria-label='Show Key']") as HTMLButtonElement;
  await act(async () => eye.click());
  expect(field.type).toBe("text");
  expect(field.value).toBe(KEY);
  expect(eye.getAttribute("aria-label")).toBe("Hide Key");
  await act(async () => eye.click());
  expect(field.type).toBe("password");
});

test("explains a refused key and lets the player correct it", async () => {
  backend.calls.sign_in = async () => ({ error: "key-rejected" });
  await open();
  await submit();
  expect(page.textContent).toContain("did not accept this key");
  expect(button("Sign In").disabled).toBe(false);
});

test("recovers when the backend fails", async () => {
  vi.spyOn(console, "warn").mockImplementation(() => {});
  backend.calls.sign_in = async () => {
    throw new Error("backend is gone");
  };
  await open();
  await submit();
  expect(page.textContent).toContain("Something went wrong");
  expect(button("Sign In").disabled).toBe(false);
  expect(backend.calls.log_warning).toHaveBeenCalledOnce();
});

const matched = (title: string): GameStatus => ({
  state: "matched",
  file: `${title}.nds`,
  game: { id: 1, title, system: "Nintendo DS", achievements: 76, points: 686, icon: "" } as never,
});

function signedInWith(statuses: Record<string, GameStatus>) {
  backend.calls.get_username = async () => "Player";
  steam.shortcuts = Object.keys(statuses).map((name, index) => ({ appId: index + 1, name }));
  backend.calls.identify = vi.fn(async (command) => Object.values(statuses)[Number(String(command).slice(8)) - 1]);
}

test("scans every game, groups the results and opens a game", async () => {
  signedInWith({ Alpha: matched("Alpha"), Beta: { state: "not-a-rom" }, Gamma: matched("Gamma") });
  await open();
  await press("Scan Games");
  expect(page.textContent).toContain("2 of 3 with achievements");
  expect(button("Not Emulated").textContent).toBe("Not Emulated1");
  const [games] = vi.mocked(backend.calls.save_scan).mock.calls[0] as [{ name: string }[]];
  expect(games.map(({ name }) => name)).toEqual(["Alpha", "Beta", "Gamma"]);

  expect(button("Gamma")).toBeUndefined();
  await press("With Achievements");
  const [[route]] = steam.navigate.mock.calls;

  await act(async () => root.render(<GamesPage />));
  const lists = [...page.querySelectorAll("section")];
  expect(lists.map(({ title }) => title)).toEqual(["With Achievements", "Not Emulated"]);
  expect(lists[0].textContent).toContain("2 games");
  expect(lists[0].id).toBe(route);
  await press("Gamma");
  expect(steam.navigate).toHaveBeenCalledWith("/library/app/3");

  await act(async () => forgetScan()); // the player clears the saved data in the menu
  expect(page.textContent).toContain("No scanned games");
});

/** Lets the test decide when the backend is done with a game. */
function answerByHand() {
  const answers: ((status: GameStatus) => void)[] = [];
  backend.calls.identify = vi.fn(() => new Promise((resolve) => answers.push(resolve)));
  return (status: GameStatus) => act(async () => answers.shift()?.(status));
}

test("fills in the results during a scan, also after the menu was closed", async () => {
  signedInWith({ Alpha: matched("Alpha"), Beta: matched("Beta") });
  const answer = answerByHand();
  await open();
  await press("Scan Games");
  expect(page.textContent).toContain("0 of 2 scannedAlpha");
  expect(button("Sign Out").disabled).toBe(true);
  expect(button("Clear").disabled).toBe(true);

  await answer(matched("Alpha"));
  await act(async () => root.render(null));
  await open();
  expect(page.textContent).toContain("1 of 2 scannedBeta");
  expect(page.textContent).toContain("With Achievements1No Achievements Yet0");
});

test("tells the player when a scan is done, also after the menu was closed", async () => {
  signedInWith({ Alpha: { state: "not-a-rom" }, Beta: matched("Beta") });
  const answer = answerByHand();
  await open();
  await press("Scan Games");
  expect(page.querySelector("progress")).not.toBeNull();
  await act(async () => root.render(null));
  await answer({ state: "not-a-rom" });
  expect(steam.toast).not.toHaveBeenCalled();
  await answer(matched("Beta"));
  expect(steam.toast).toHaveBeenCalledOnce();
  const [toast] = steam.toast.mock.calls[0];
  expect(toast).toMatchObject({ title: "Scan finished", body: "1 of 2 games with achievements" });
  toast.onClick();
  expect(steam.navigate).toHaveBeenCalledWith("/emu-retroachievements/games/matched");

  await open();
  expect(page.querySelector("progress")).toBeNull();
});

test("stops at once, without waiting for the game that is being checked", async () => {
  signedInWith({ Alpha: matched("Alpha"), Beta: matched("Beta"), Gamma: matched("Gamma") });
  const answer = answerByHand();
  await open();
  await press("Scan Games");
  await answer(matched("Alpha"));
  const stop = button("Stop");
  await press("Stop");
  expect(page.textContent).toContain("1 of 1 with achievements");
  expect(page.textContent).toContain("2 games not scanned");
  expect(button("Scan Again")).toBe(stop); // or a controller would lose its place

  await answer(matched("Beta"));
  expect(steam.toast).not.toHaveBeenCalled();
  expect(backend.calls.identify).toHaveBeenCalledTimes(2);
  expect(page.textContent).toContain("2 games not scanned");
});

test("says so when it has to wait for RetroAchievements", async () => {
  vi.useFakeTimers();
  signedInWith({ Alpha: matched("Alpha") });
  const answer = answerByHand();
  await open();
  await press("Scan Games");
  const second = () => act(() => vi.advanceTimersByTimeAsync(1_000));
  await second();
  expect(page.textContent).not.toContain("Waiting");
  backend.calls.is_waiting = vi.fn(async () => true);
  await second();
  expect(page.textContent).toContain("Waiting for RetroAchievements");

  await answer(matched("Alpha"));
  expect(page.textContent).not.toContain("Waiting");
  vi.mocked(backend.calls.is_waiting).mockClear();
  await second();
  expect(backend.calls.is_waiting).not.toHaveBeenCalled();
});

test("stops when RetroAchievements does not answer, and keeps the earlier results", async () => {
  signedInWith({ Alpha: { state: "unavailable", file: "a.nds", reason: "no-answer" }, Beta: matched("Beta") });
  const saved = [{ appId: 1, name: "Alpha", status: matched("Alpha") }];
  backend.calls.saved_scan = async () => ({ time: 1_700_000_000, games: saved });
  await open();
  await press("Scan Again");
  expect(backend.calls.identify).toHaveBeenCalledOnce();
  expect(backend.calls.save_scan).not.toHaveBeenCalled();
  expect(page.textContent).toContain("did not answer");
  expect(steam.toast.mock.calls[0][0]).toMatchObject({
    title: "Scan stopped",
    body: "RetroAchievements did not answer.",
  });
  expect(page.textContent).toContain("1 of 1 with achievements");
});

test("stops at once when the player is not signed in", async () => {
  signedInWith({ Alpha: { state: "signed-out", file: "a.nds" }, Beta: matched("Beta") });
  await open();
  await press("Scan Games");
  expect(backend.calls.identify).toHaveBeenCalledOnce();
  expect(backend.calls.save_scan).not.toHaveBeenCalled();
});

test("goes on when one game cannot be checked", async () => {
  vi.spyOn(console, "warn").mockImplementation(() => {});
  signedInWith({ Alpha: matched("Alpha"), Beta: matched("Beta") });
  backend.calls.identify = vi.fn(async (command) => {
    if (command === "command 1") throw new Error("broken");
    return matched("Beta");
  });
  await open();
  await press("Scan Games");
  expect(page.textContent).toContain("1 of 2 with achievements");
  expect(button("Unreadable")).toBeDefined();
});

test("leaves out games that are no longer in the library", async () => {
  signedInWith({ Alpha: matched("Alpha") });
  const saved = [1, 9].map((appId) => ({ appId, name: `Game ${appId}`, status: matched("") }));
  backend.calls.saved_scan = async () => ({ time: 1_700_000_000, games: saved });
  await open();
  expect(page.textContent).toContain("1 of 1 with achievements");
});

test("clears the saved data and stays signed in", async () => {
  signedInWith({ Alpha: matched("Alpha") });
  await open();
  await press("Scan Games");
  expect(page.textContent).toContain("469 KB");
  const before = version();
  backend.calls.saved_data = async () => ({ hashes: 0, lists: 0, bytes: 0 });
  await press("Clear");
  expect(backend.calls.clear_saved_data).toHaveBeenCalledOnce();
  expect(backend.calls.sign_out).not.toHaveBeenCalled();
  expect(version()).toBe(before + 1);
  expect(button("Scan Games")).toBeDefined();
  expect(button("Clear").disabled).toBe(true);
});

test("lets Decky install a new version", async () => {
  const update = { name: "Plugin", version: "1.3.0", address: "https://github.com/plugin.zip", hash: "abc" };
  const call = vi.fn(async () => undefined);
  vi.stubGlobal("DeckyBackend", { call });
  await open();
  expect(page.textContent).toContain("Up to date1.2.3");
  expect(button("Update")).toBeUndefined();
  expect(backend.calls.check_for_update).toHaveBeenLastCalledWith(false);

  backend.calls.check_for_update = vi.fn(async () => ({ current: "1.2.3", update, failed: false }));
  const check = button("Check for Updates");
  await press("Check for Updates");
  expect(backend.calls.check_for_update).toHaveBeenLastCalledWith(true);
  expect(page.textContent).toContain("Current Version1.2.3Update Available1.3.0Update");
  expect(page.textContent?.match(/Update Available/g)).toHaveLength(1);
  expect(button("Update")).toBe(check); // the player finds it where they asked
  await press("Update");
  const [address, name, version, hash] = [update.address, update.name, update.version, update.hash];
  expect(call).toHaveBeenCalledWith("utilities/install_plugin", address, name, version, hash, 2);
});

test("puts a new version at the bottom when the menu opens", async () => {
  const update = { name: "Plugin", version: "1.3.0", address: "https://github.com/plugin.zip", hash: "abc" };
  backend.calls.check_for_update = async () => ({ current: "1.2.3", update, failed: false });
  await open();
  expect(page.textContent).toContain("Console BadgeCurrent Version1.2.3Update Available1.3.0Update");
});

test("says when it could not look for a new version", async () => {
  backend.calls.check_for_update = async () => ({ current: "1.2.3", update: null, failed: true });
  await open();
  expect(page.textContent).toContain("Could not check for updates");
});
