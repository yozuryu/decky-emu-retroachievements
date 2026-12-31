import { act, Component, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { connectCovers } from "../src/steam/covers";

const steam = vi.hoisted(() => ({ variables: [] as unknown[] }));

vi.mock("@decky/ui", async () => ({
  ...(await vi.importActual<object>("@decky/ui/dist/utils/patcher.js")),
  findVar: (matches: (value: unknown) => boolean) => steam.variables.find(matches),
}));

const shortcut = { appid: 1, BIsShortcut: () => true };
const steamGame = { appid: 2, BIsShortcut: () => false };

const Broken = (): ReactNode => {
  throw new Error("broken badge");
};

class Cover extends Component<{ app?: object }> {
  GetAssetImage() {}
  render(): ReactNode {
    return <img alt="cover" />;
  }
}

/** Stand in for Steam's two kinds of cover. New classes each time, because the plugin patches them. */
function createCovers() {
  class Upright extends Cover {
    OnVerticalCapsuleLoad() {}
    render() {
      return super.render();
    }
  }
  class Wide extends Cover {
    OnLandscapeImageLoaded() {}
    render() {
      return super.render();
    }
  }
  return { Upright, Wide };
}

const COVER = '<img alt="cover">';
let covers: ReturnType<typeof createCovers>;
let root: Root;
let page: HTMLElement;
let disconnect: (() => void) | undefined;
const report = vi.fn();
const draw = (appId: number) => <i>{appId}</i>;

const show = (app?: object) =>
  act(() =>
    root.render(
      <>
        <covers.Upright app={app} />
        <covers.Wide app={app} />
      </>,
    ),
  );

beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.spyOn(console, "debug").mockImplementation(() => {});
  report.mockReset();
  covers = createCovers();
  steam.variables = [() => {}, covers.Upright, covers.Wide];
  page = document.createElement("div");
  root = createRoot(page);
});

afterEach(() => {
  act(() => root.unmount());
  disconnect?.();
  disconnect = undefined;
  vi.unstubAllGlobals();
});

test("draws on both kinds of cover, only for non-Steam games", () => {
  disconnect = connectCovers(draw, report);
  show(shortcut);
  expect(page.innerHTML).toBe(`${COVER}<i>1</i>${COVER}<i>1</i>`);
  show(steamGame);
  expect(page.innerHTML).toBe(COVER + COVER);
  show(undefined);
  expect(page.innerHTML).toBe(COVER + COVER);
  expect(report).not.toHaveBeenCalled();
});

test("takes everything off the open page again", () => {
  const { render } = covers.Upright.prototype;
  const remove = connectCovers(draw, report);
  show(shortcut);
  act(remove);
  expect(page.innerHTML).toBe(COVER + COVER);
  expect(covers.Upright.prototype.render).toBe(render);
});

test("keeps the covers when a badge crashes", () => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  disconnect = connectCovers(() => <Broken />, report);
  show(shortcut);
  expect(page.innerHTML).toBe(COVER + COVER);
  expect(report).toHaveBeenCalledOnce();
});

test("reports a kind of cover that it cannot find, and goes on with the other", () => {
  steam.variables = [covers.Wide];
  disconnect = connectCovers(draw, report);
  show(shortcut);
  expect(page.innerHTML).toBe(`${COVER}${COVER}<i>1</i>`);
  expect(report).toHaveBeenCalledOnce();
});

test("reports once when Steam's covers have changed", () => {
  disconnect = connectCovers(draw, report);
  show({ appid: 1 });
  expect(page.innerHTML).toBe(COVER + COVER);
  expect(report).toHaveBeenCalledOnce();
});
