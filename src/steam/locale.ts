import { findVar } from "@decky/ui";

declare const LocalizationManager: { GetPreferredLocales?(): string[] } | undefined;

let config: { COUNTRY?: string } | undefined;

/** The locales Steam writes dates with on a game's page: the player's language alone. */
export const dateLocales = (): string[] | undefined =>
  typeof LocalizationManager === "undefined" ? undefined : LocalizationManager.GetPreferredLocales?.();

/** The locales Steam writes numbers with: the player's language, as used in their country. */
export function numberLocales(): string[] | undefined {
  config ??= findVar((value) => typeof value?.COUNTRY === "string" && typeof value.LANGUAGE === "string") ?? {};
  const country = config?.COUNTRY;
  return dateLocales()?.map((language) => (country && language.length === 2 ? `${language}-${country}` : language));
}
