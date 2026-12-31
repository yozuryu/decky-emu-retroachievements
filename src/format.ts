// Writes numbers and dates the way Steam does, in the player's regional format.
declare const LocalizationManager: { GetPreferredLocales?(): string[] } | undefined;

const locales = () =>
  typeof LocalizationManager === "undefined" ? undefined : LocalizationManager.GetPreferredLocales?.();

const write = (time: number, options: Intl.DateTimeFormatOptions) =>
  new Date(time * 1000).toLocaleDateString(locales(), options);

export const number = (value: number) => value.toLocaleString(locales());

/** "1 point", "2 points" */
export const count = (value: number, noun: string) => `${number(value)} ${noun}${value === 1 ? "" : "s"}`;

export const percent = (value: number, digits = 0) =>
  (value / 100).toLocaleString(locales(), {
    style: "percent",
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  });

/** A day in the activity feed. The year is left out when it is the current one. */
export function day(time: number): string {
  const thisYear = new Date(time * 1000).getFullYear() === new Date().getFullYear();
  return write(time, { month: "long", day: "numeric", ...(thisYear ? {} : { year: "numeric" }) });
}

export const date = (time: number) => write(time, { day: "numeric", month: "short", year: "numeric" });

/** A release date, which RetroAchievements may know only to the month or the year. */
export const releaseDate = (time: number, precision: "day" | "month" | "year" | null) =>
  write(time, {
    timeZone: "UTC",
    year: "numeric",
    ...(precision === "year" ? {} : { month: "short" }),
    ...(precision === "month" || precision === "year" ? {} : { day: "numeric" }),
  });

export function duration(seconds: number): string {
  const minutes = Math.round(seconds / 60);
  return minutes < 60 ? count(minutes, "minute") : count(Math.round(minutes / 6) / 10, "hour");
}
