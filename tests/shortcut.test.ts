import { afterEach, expect, test, vi } from "vitest";
import { isOnAnotherDevice, listShortcuts, screenshotIds } from "../src/steam/shortcut";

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

test("knows the cut ids that Steam files screenshots under, unless another game has them too", () => {
  // Found on a Steam Deck, and the example in https://github.com/ValveSoftware/steam-for-linux/issues/9335.
  const ids = [0xd1aae325, 0xc44905c4, 0x80000001, 0x81000001, 0x80000002, 2];
  const allApps = ids.map((id) => ({
    ...app(id, String(id), undefined, id !== 2),
    GetGameID: () => String((BigInt(id) << 32n) | 0x2000000n),
  }));
  vi.stubGlobal("appStore", {
    allApps,
    GetAppOverviewByAppID: (id: number) => allApps.find(({ appid }) => appid === id) ?? null,
  });
  expect(screenshotIds(0xd1aae325)).toEqual(["15108137648054599680", "1152049957", "11199269"]);
  expect(screenshotIds(0xc44905c4)).toEqual(["14143842444139036672", "273221060", "4785604"]);
  expect(screenshotIds(0x80000001)).toHaveLength(1); // another shortcut has the same last 24 bits
  expect(screenshotIds(0x81000001)).toEqual([expect.any(String), "67108865"]); // but not the same last 30
  expect(screenshotIds(0x80000002)).toHaveLength(1); // a Steam game has it
});
