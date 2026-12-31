// Writes numbers and dates the way Steam does on a game's page.
import { dateLocales, numberLocales } from "./steam/locale";

const write = (time: number, options: Intl.DateTimeFormatOptions) =>
  new Date(time * 1000).toLocaleDateString(dateLocales(), options);

export const number = (value: number) => value.toLocaleString(numberLocales());

/** "1 point", "2 points" */
export const count = (value: number, noun: string) => `${number(value)} ${noun}${value === 1 ? "" : "s"}`;

export const percent = (value: number, digits = 0) =>
  (value / 100).toLocaleString(numberLocales(), {
    style: "percent",
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  });

export const date = (time: number) => write(time, { day: "numeric", month: "short", year: "numeric" });

/** A day in the activity feed: "Today", "Yesterday", "December 5", or "Dec 5, 2025" in an earlier year. */
export function day(time: number): string {
  const then = new Date(time * 1000);
  const today = new Date();
  if (then.toDateString() === today.toDateString()) return "Today";
  const yesterday = new Date(today.getFullYear(), today.getMonth(), today.getDate() - 1);
  if (then.toDateString() === yesterday.toDateString()) return "Yesterday";
  return then.getFullYear() === today.getFullYear() ? write(time, { month: "long", day: "numeric" }) : date(time);
}

/** A release date, which RetroAchievements may know only to the month or the year. */
export const releaseDate = (time: number, precision: "day" | "month" | "year" | null) =>
  write(time, {
    timeZone: "UTC",
    year: "numeric",
    ...(precision === "year" ? {} : { month: "short" }),
    ...(precision === "month" || precision === "year" ? {} : { day: "numeric" }),
  });

/** "Today, 14:05" or "Dec 5, 2026, 14:05" */
export function moment(time: number): string {
  const then = new Date(time * 1000);
  const isToday = then.toDateString() === new Date().toDateString();
  const clock = then.toLocaleTimeString(numberLocales(), { hour: "2-digit", minute: "2-digit" });
  return `${isToday ? "Today" : date(time)}, ${clock}`;
}

/** "470 KB", "1.2 MB" */
export function fileSize(bytes: number): string {
  const kilobytes = Math.ceil(bytes / 1024);
  return kilobytes < 1024 ? `${number(kilobytes)} KB` : `${number(Math.round(kilobytes / 102.4) / 10)} MB`;
}

/** "69 mins", "4.6 hrs" */
export function hours(seconds: number): string {
  const minutes = Math.round(seconds / 60);
  if (minutes < 120) return `${minutes} ${minutes === 1 ? "min" : "mins"}`;
  return `${number(Math.round(minutes / 6) / 10)} hrs`;
}

export function duration(seconds: number): string {
  const minutes = Math.round(seconds / 60);
  return minutes < 60 ? count(minutes, "minute") : count(Math.round(minutes / 6) / 10, "hour");
}
