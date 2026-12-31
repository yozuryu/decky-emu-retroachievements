import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { connectPlayBar, type PlayBar } from "../src/steam/playBar";

interface Details {
  name: string;
  nPlaytimeForever: number;
  rtLastTimePlayed: number;
}

/** What Steam's store keeps about one app. Like Steam's, it does not give back the very object it was given. */
class App {
  listeners = new Set<(details?: Details) => void>();
  #details?: Details;

  get details() {
    return this.#details && { ...this.#details };
  }

  set details(details) {
    this.#details = details;
  }
}

/** Stands in for Steam's store of what it knows about each app. */
class Store {
  apps = new Map<number, App>();

  GetAppData(appId: number) {
    const app = this.apps.get(appId) ?? new App();
    this.apps.set(appId, app);
    return app;
  }

  RegisterForAppData(appId: number, listener: (details?: Details) => void) {
    const app = this.GetAppData(appId);
    app.listeners.add(listener);
    listener(app.details);
    return { unregister: () => app.listeners.delete(listener) };
  }

  /** Steam learned something new about the app. */
  change(appId: number, details: Details) {
    const app = this.GetAppData(appId);
    app.details = details;
    for (const listener of app.listeners) listener(details);
  }
}

const details = (minutes = 0, last = 0): Details => ({
  name: "Game",
  nPlaytimeForever: minutes,
  rtLastTimePlayed: last,
});
const report = vi.fn();
let store: Store;
let bar: PlayBar;

beforeEach(() => {
  store = new Store();
  vi.stubGlobal("appDetailsStore", store);
  report.mockReset();
  bar = connectPlayBar(report);
});

afterEach(() => vi.unstubAllGlobals());

const shown = (appId = 1) => store.GetAppData(appId).details;

test("fills in the play time, also after Steam replaces the details", () => {
  bar.show(1, { time: 17_243, last: 2000 });
  expect(shown()).toBeUndefined(); // Steam has not answered yet
  store.change(1, details());
  expect(shown()).toEqual(details(287, 2000));
  store.change(1, { ...details(), name: "New name" });
  expect(shown()).toEqual({ ...details(287, 2000), name: "New name" });
});

test("keeps what Steam knows when that is more", () => {
  store.change(1, details(500, 3000));
  bar.show(1, { time: 60, last: 2000 });
  expect(shown()).toEqual(details(500, 3000));
});

test("shows new values instead of adding to its own", () => {
  store.change(1, details());
  bar.show(1, { time: 600, last: 2000 });
  bar.show(1, { time: 300, last: 1000 }); // another account
  expect(shown()).toEqual(details(5, 1000));
});

test("gives Steam its own details back", () => {
  store.change(1, details());
  store.change(2, details());
  bar.show(1, { time: 600, last: 2000 });
  bar.show(2, { time: 600, last: 2000 });
  expect(shown(1)).toEqual(details());
  bar.show(2, null);
  expect(shown(2)).toEqual(details());
  bar.show(1, { time: 600, last: 2000 });
  bar.disconnect();
  expect(shown(1)).toEqual(details());
  expect([...store.apps.values()].flatMap((app) => [...app.listeners])).toEqual([]);
});

test("reports once when Steam has changed", () => {
  vi.stubGlobal("appDetailsStore", undefined);
  bar.show(1, { time: 600, last: 2000 });
  bar.show(1, { time: 600, last: 2000 });
  bar.disconnect();
  expect(report).toHaveBeenCalledOnce();
});
