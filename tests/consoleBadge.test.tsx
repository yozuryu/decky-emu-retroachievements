import { act, StrictMode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import type { Settings } from "../src/backend";
import { ConsoleBadge } from "../src/ConsoleBadge";
import { describeConsole } from "../src/consoles";
import { changeSettings } from "../src/settings";

const backend = vi.hoisted(() => ({ console: vi.fn<(command: string) => Promise<number | null>>() }));

vi.mock("../src/steam/shortcut", () => ({ getLaunchCommand: async (appId: number) => `command ${appId}` }));
vi.mock("@decky/api", () => ({
  callable:
    (method: string) =>
    async (...args: [string]) =>
      method === "console" ? backend.console(...args) : undefined,
}));

const [SWITCH, PS2] = [-1, 21];
let root: Root;
let page: HTMLElement;
let appId = 0; // a new game for each test, as consoles are remembered

const show = (...appIds: number[]) =>
  act(async () =>
    root.render(
      <StrictMode>
        {appIds.map((id) => (
          <ConsoleBadge key={id} appId={id} />
        ))}
      </StrictMode>,
    ),
  );
const set = (change: Partial<Settings>) => act(async () => changeSettings(change));
const icon = () => page.querySelector("img") as HTMLImageElement;

beforeEach(async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  appId += 10;
  backend.console.mockReset().mockResolvedValue(PS2);
  page = document.createElement("div");
  root = createRoot(page);
  await set({ badge: true, badgeStyle: "fold", badgeCorner: "bottom-left", badgeEdge: "bottom", badgeName: "long" });
});

afterEach(() => {
  act(() => root.unmount());
  vi.unstubAllGlobals();
});

test("asks once for the console of each game", async () => {
  await show(appId, appId + 1);
  await show();
  await show(appId, appId + 1);
  expect(backend.console.mock.calls).toEqual([[`command ${appId}`], [`command ${appId + 1}`]]);
  expect(page.querySelectorAll("img")).toHaveLength(2);
  expect(icon().src).toBe("https://static.retroachievements.org/assets/images/system/ps2.png");
});

test("shows nothing for a game that is not emulated, or of a console it does not know", async () => {
  backend.console.mockResolvedValueOnce(null).mockResolvedValueOnce(9999);
  await show(appId, appId + 1);
  expect(page.innerHTML).toBe("");
});

test("does not even ask when the player has turned it off", async () => {
  await set({ badge: false });
  await show(appId);
  expect(page.innerHTML).toBe("");
  expect(backend.console).not.toHaveBeenCalled();
});

test("changes its style and position at once", async () => {
  await show(appId);
  for (const corner of ["top-left", "bottom-right"] as const) {
    for (const badgeStyle of ["fold", "plain"] as const) {
      await set({ badgeStyle, badgeCorner: corner });
      const [vertical, horizontal] = corner.split("-");
      expect(icon().style.getPropertyValue(vertical)).not.toBe("");
      expect(icon().style.getPropertyValue(horizontal)).not.toBe("");
      expect(page.textContent).toBe("");
    }
  }
  for (const badgeEdge of ["top", "left"] as const) {
    await set({ badgeStyle: "spine", badgeEdge });
    expect((icon().parentElement as HTMLElement).style.getPropertyValue(badgeEdge)).toBe("0px");
    expect(page.textContent).toBe("PlayStation 2");
  }
  await set({ badgeName: "short" });
  expect(page.textContent).toBe("PS2");
});

test.each(["fold", "plain"] as const)("writes the name where there is no icon, as a %s", async (badgeStyle) => {
  await set({ badgeStyle });
  backend.console.mockResolvedValueOnce(SWITCH);
  await show(appId);
  expect(page.textContent).toBe("Switch");
  await show(appId + 1);
  await act(async () => icon().dispatchEvent(new Event("error")));
  expect(page.textContent).toBe("PS2");
});

test("asks again later if Steam or the backend did not answer", async () => {
  vi.spyOn(console, "warn").mockImplementation(() => {});
  backend.console.mockRejectedValueOnce(new Error("no answer"));
  await show(appId);
  expect(page.innerHTML).toBe("");
  await show();
  await show(appId);
  expect(icon()).not.toBeNull();
});

test("writes an icon's name so that it fits in an address", () => {
  expect(describeConsole(60)?.icon).toMatch(/\/g%26w\.png$/);
});
