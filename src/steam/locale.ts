import { findVar } from "@decky/ui";

declare const LocalizationManager: { GetPreferredLocales?(): string[] } | undefined;

let config: { COUNTRY?: string } | undefined;

/** The locales Steam writes numbers and dates with: the player's language, as used in their country. */
export function steamLocales(): string[] | undefined {
  const languages =
    typeof LocalizationManager === "undefined" ? undefined : LocalizationManager.GetPreferredLocales?.();
  config ??= findVar((value) => typeof value?.COUNTRY === "string" && typeof value.LANGUAGE === "string") ?? {};
  const country = config?.COUNTRY;
  return languages?.map((language) => (country && language.length === 2 ? `${language}-${country}` : language));
}
