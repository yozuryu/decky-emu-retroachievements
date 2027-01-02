import { act, Component, type ReactElement, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { addPanels, type PanelPlacement, type ShortcutGame } from "../src/steam/gamePage";

type Listener = (location: { pathname: string }) => void;

const steam = vi.hoisted(() => ({ variables: [] as unknown[], listeners: new Set<unknown>() }));

vi.mock("@decky/ui", async () => ({
  ...(await vi.importActual<object>("@decky/ui/dist/utils/patcher.js")),
  findVar: (matches: (value: unknown) => boolean) => steam.variables.find(matches),
  Router: {
    WindowStore: {
      GamepadUIMainWindowInstance: {
        m_history: {
          location: { pathname: "/" },
          listen(listener: unknown) {
            steam.listeners.add(listener);
            return () => steam.listeners.delete(listener);
          },
        },
      },
    },
  },
}));

const shortcut = { appid: 1, display_name: "Homebrew", BIsShortcut: () => true };
const steamGame = { appid: 2, display_name: "Store game", BIsShortcut: () => false };

const SteamContent = (_props: { overview: unknown }) => <p>Steam content</p>;
const Panel = ({ appId, name }: ShortcutGame) => <aside>{`${name} ${appId}`}</aside>;
const BrokenPanel = (): ReactNode => {
  throw new Error("broken panel");
};

const after: PanelPlacement = { place: "after", show: (game) => <Panel {...game} /> };
const panels = {
  activity: after,
  achievements: { ...after, place: "before" },
  friends: after,
  info: {
    place: "instead",
    show: (game, steamContent) => (
      <section>
        <Panel {...game} />
        {steamContent}
      </section>
    ),
  },
} satisfies Record<string, PanelPlacement>;
const broken: PanelPlacement = { place: "after", show: () => <BrokenPanel /> };

/** Stands in for Steam's wrapper around the content of a tab. A new class each time, because the plugin patches it. */
function createTabSection() {
  return class extends Component<{ name: string; children: ReactElement }> {
    parent = { RegisterSection(_name: string, _section: unknown) {} };
    render(): ReactNode {
      return <div ref={() => this.parent.RegisterSection(this.props.name, this)}>{this.props.children}</div>;
    }
  };
}

let TabSection: ReturnType<typeof createTabSection>;
let root: Root;
let page: HTMLElement;
let remove: (() => void) | undefined;
const report = vi.fn();

const show = (name: string, overview: unknown) =>
  act(() =>
    root.render(
      <TabSection name={name}>
        <SteamContent overview={overview} />
      </TabSection>,
    ),
  );

const openPage = (pathname: string) => {
  for (const listener of steam.listeners) (listener as Listener)({ pathname });
};

beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.stubGlobal("appStore", { GetAppOverviewByAppID: (id: number) => (id === shortcut.appid ? shortcut : steamGame) });
  vi.spyOn(console, "debug").mockImplementation(() => {});
  report.mockReset();
  TabSection = createTabSection();
  steam.variables = [() => {}, TabSection];
  page = document.createElement("div");
  root = createRoot(page);
});

afterEach(() => {
  act(() => root.unmount());
  remove?.();
  remove = undefined;
  steam.listeners.clear();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

test.each([
  ["activity", "<p>Steam content</p><aside>Homebrew 1</aside>"],
  ["achievements", "<aside>Homebrew 1</aside><p>Steam content</p>"],
  ["friends", "<p>Steam content</p><aside>Homebrew 1</aside>"],
  ["info", "<section><aside>Homebrew 1</aside><p>Steam content</p></section>"],
])("puts the panel in its place in the %s tab of a shortcut", (name, content) => {
  remove = addPanels(panels, report);
  show(name, shortcut);
  expect(page.innerHTML).toBe(`<div>${content}</div>`);
  expect(report).not.toHaveBeenCalled();
});

test.each([
  ["a Steam game", "activity", steamGame],
  ["another tab of a Steam game", "info", steamGame],
  ["a section it does not know", "something-new", {}],
])("leaves %s unchanged", (_case, name, overview) => {
  remove = addPanels(panels, report);
  show(name, overview);
  expect(page.innerHTML).toBe("<div><p>Steam content</p></div>");
  expect(report).not.toHaveBeenCalled();
});

test("removes the panel from the open page and restores Steam's render", () => {
  const original = TabSection.prototype.render;
  const removePanel = addPanels(panels, report);
  show("activity", shortcut);
  act(removePanel);
  expect(page.innerHTML).toBe("<div><p>Steam content</p></div>");
  expect(TabSection.prototype.render).toBe(original);
  expect(steam.listeners.size).toBe(0);
});

test("does nothing but report when Steam's component is missing", () => {
  steam.variables = [];
  remove = addPanels(panels, report);
  expect(report).toHaveBeenCalledOnce();
});

test("shows Steam's page and reports once when the game data has changed shape", () => {
  remove = addPanels(panels, report);
  show("activity", { appid: "1" });
  show("activity", { appid: "1" });
  expect(page.innerHTML).toBe("<div><p>Steam content</p></div>");
  expect(report).toHaveBeenCalledOnce();
});

test("a crashing panel is removed, and is reported even after an earlier problem", () => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  remove = addPanels({ ...panels, activity: broken, info: { ...broken, place: "instead" } }, report);
  show("activity", { appid: "1" });
  show("activity", shortcut);
  show("activity", shortcut);
  expect(page.innerHTML).toBe("<div><p>Steam content</p></div>");
  expect(report).toHaveBeenCalledTimes(2);
  expect(report).toHaveBeenLastCalledWith(expect.stringContaining("crashed"), expect.any(Error));

  show("info", shortcut); // the panel replaced Steam's content here, so that has to come back
  expect(page.innerHTML).toBe("<div><p>Steam content</p></div>");
  show("friends", shortcut);
  expect(page.innerHTML).toContain("Homebrew");
});

test("a crashed panel stays off when the page is opened again", () => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  const showPanel = vi.fn(broken.show);
  remove = addPanels({ ...panels, activity: { ...broken, show: showPanel } }, report);
  show("activity", shortcut);
  act(() => root.render(null));
  showPanel.mockClear();
  show("activity", shortcut);
  expect(page.innerHTML).toBe("<div><p>Steam content</p></div>");
  expect(showPanel).not.toHaveBeenCalled();
});

test("reports a shortcut page on which no known tab appears", () => {
  vi.useFakeTimers();
  remove = addPanels(panels, report);
  openPage("/library/app/2");
  vi.advanceTimersByTime(60_000);
  expect(report).not.toHaveBeenCalled();
  openPage("/library/app/1");
  vi.advanceTimersByTime(60_000);
  expect(report).toHaveBeenCalledOnce();
});

test("draws Steam's content in another way only for shortcuts, and as it was if that fails", () => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  const adapt = vi.fn((content: ReactNode) => <b>{content}</b>);
  const removePanels = addPanels({ ...panels, achievements: { ...panels.achievements, adapt } }, report);
  show("achievements", steamGame);
  expect(page.innerHTML).toBe("<div><p>Steam content</p></div>");
  show("achievements", shortcut);
  expect(page.innerHTML).toBe("<div><aside>Homebrew 1</aside><b><p>Steam content</p></b></div>");
  act(removePanels);
  expect(page.innerHTML).toBe("<div><p>Steam content</p></div>");

  remove = addPanels({ ...panels, achievements: { ...panels.achievements, adapt: () => <BrokenPanel /> } }, report);
  show("achievements", shortcut);
  expect(page.innerHTML).toContain("<p>Steam content</p>");
  expect(report).toHaveBeenCalledOnce();
});
