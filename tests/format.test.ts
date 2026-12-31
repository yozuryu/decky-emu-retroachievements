import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { date, day, duration, fileSize, hours, moment, number, releaseDate } from "../src/format";

vi.mock("@decky/ui", () => {
  const variables = [undefined, { COUNTRY: "FR" }, { LANGUAGE: "german" }, { COUNTRY: "GB", LANGUAGE: "english" }];
  return { findVar: (matches: (value: unknown) => boolean) => variables.find(matches) };
});

const at = (...parts: [year: number, month: number, day: number, hour?: number, minute?: number]) =>
  new Date(...parts).getTime() / 1000;

beforeEach(() => {
  vi.useFakeTimers({ now: new Date(2026, 11, 31, 15) });
  vi.stubGlobal("LocalizationManager", { GetPreferredLocales: () => ["en"] });
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

test("writes dates in the player's language, whatever their country", () => {
  expect(date(at(2026, 11, 5))).toBe("Dec 5, 2026");
  vi.stubGlobal("LocalizationManager", { GetPreferredLocales: () => ["de"] });
  expect(date(at(2026, 11, 5))).toBe("5. Dez. 2026");
});

test("writes numbers the way the player's country does", () => {
  vi.stubGlobal("LocalizationManager", { GetPreferredLocales: () => ["de"] });
  expect(number(1234.5)).toBe("1.234,5");
});

test("shortens a day of an earlier year, and adds the year", () => {
  expect(day(at(2026, 0, 2))).toBe("January 2");
  expect(day(at(2025, 11, 31))).toBe("Dec 31, 2025");
});

test("names the last two days", () => {
  expect(day(at(2026, 11, 31, 1))).toBe("Today");
  expect(day(at(2026, 11, 30, 23))).toBe("Yesterday");
  expect(day(at(2026, 11, 29, 23))).toBe("December 29");
});

test("says when something happened today", () => {
  expect(moment(at(2026, 11, 31, 14, 5))).toBe("Today, 14:05");
  expect(moment(at(2026, 11, 30, 14, 5))).toBe("Dec 30, 2026, 14:05");
});

test("writes a release date only as precisely as it is known", () => {
  const released = Date.UTC(1990, 1, 1) / 1000;
  expect(releaseDate(released, "day")).toBe("Feb 1, 1990");
  expect(releaseDate(released, null)).toBe("Feb 1, 1990");
  expect(releaseDate(released, "month")).toBe("Feb 1990");
  expect(releaseDate(released, "year")).toBe("1990");
});

test("picks a fitting unit", () => {
  expect(fileSize(1023 * 1024)).toBe("1,023 KB");
  expect(fileSize(1024 * 1024)).toBe("1 MB");
  expect(fileSize(1_300_000)).toBe("1.2 MB");
  expect(duration(59 * 60)).toBe("59 minutes");
  expect(duration(90 * 60)).toBe("1.5 hours");
  expect(number(1234.5)).toBe("1,234.5");
});

test("writes the time in a game like Steam's list of friends", () => {
  expect([0, 60, 4140, 7140, 7200, 16_560].map(hours)).toEqual([
    "0 mins",
    "1 min",
    "69 mins",
    "119 mins",
    "2 hrs",
    "4.6 hrs",
  ]);
});
