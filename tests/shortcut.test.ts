import { afterEach, expect, test, vi } from "vitest";
import { isOnAnotherDevice, listShortcuts } from "../src/steam/shortcut";

const app = (appid: number, display_name: string, devices?: string[], shortcut = true) => ({
  appid,
  display_name,
  BIsShortcut: () => shortcut,
  per_client_data: devices?.map((clientid) => ({ clientid })),
});

afterEach(() => vi.unstubAllGlobals());

test("tells the games on this device from those that only another one has", () => {
  const allApps = [
    app(1, "Here", ["0"]),
    app(2, "Both", ["123", "0"]),
    app(3, "Elsewhere", ["123"]),
    app(4, "Store game", ["0"], false),
    app(5, "Unknown"), // in case Steam stops saying it
  ];
  vi.stubGlobal("appStore", {
    allApps,
    GetAppOverviewByAppID: (id: number) => allApps.find(({ appid }) => appid === id) ?? null,
  });
  expect(listShortcuts().map(({ name }) => name)).toEqual(["Both", "Here", "Unknown"]);
  expect([1, 2, 3, 5, 9].filter(isOnAnotherDevice)).toEqual([3]);
});
