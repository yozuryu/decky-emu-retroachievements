import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { date, day, duration, fileSize, moment, number, releaseDate } from "../src/format";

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

test("writes dates the way the player's country does", () => {
  expect(date(at(2026, 11, 5))).toBe("5 Dec 2026");
  vi.stubGlobal("LocalizationManager", { GetPreferredLocales: () => ["en-US"] });
  expect(date(at(2026, 11, 5))).toBe("Dec 5, 2026");
});

test("leaves out the year only when it is the current one", () => {
  expect(day(at(2026, 0, 2))).toBe("2 January");
  expect(day(at(2025, 11, 31))).toBe("31 December 2025");
});

test("says when something happened today", () => {
  expect(moment(at(2026, 11, 31, 14, 5))).toBe("Today, 14:05");
  expect(moment(at(2026, 11, 30, 14, 5))).toBe("30 Dec 2026, 14:05");
});

test("writes a release date only as precisely as it is known", () => {
  const released = Date.UTC(1990, 1, 1) / 1000;
  expect(releaseDate(released, "day")).toBe("1 Feb 1990");
  expect(releaseDate(released, null)).toBe("1 Feb 1990");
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
