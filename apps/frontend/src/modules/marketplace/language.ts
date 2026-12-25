import { computed, type ComputedRef } from "vue";

import type { ApiData } from "@/core/api/client";
import { useAppI18n } from "@/core/i18n";

import type { MarketplacePackage } from "./api";

type PackageDetail = ApiData<"getMarketplacePackage">;

/** Texts by further language, as the API names them; a language missing shows the original. */
type Translated<T> = Partial<Record<string, T | undefined>> | undefined;

/** The original with the fields the translation holds put over it (`null` in a translation keeps the original's). */
function over<T extends object>(original: T, translation: object | undefined): T {
  if (!translation) return original;
  const fields = Object.entries(translation).filter(([, value]) => value !== null && value !== undefined);

  return { ...original, ...Object.fromEntries(fields) };
}

/** A listed package with title and summary in `language` where it is translated into it. */
export function packageIn<T extends Pick<MarketplacePackage, "title" | "summary" | "translations">>(entry: T, language: string): T {
  return over(entry, (entry.translations as Translated<Pick<T, "title" | "summary">>)?.[language]);
}

/**
 * A package's page in `language`: its texts, the names and previews of its content and the
 * captions of its pictures, each where translated.
 */
export function packageDetailIn(detail: PackageDetail, language: string): PackageDetail {
  const translation = (detail.translations as Translated<Pick<PackageDetail, "title" | "summary" | "description" | "descriptionHtml">>)?.[language];

  return {
    ...over(detail, translation),
    pictures: detail.pictures.map((picture) => ({ ...picture, name: (picture.translations as Translated<string>)?.[language] ?? picture.name })),
    version: {
      ...detail.version,
      contents: detail.version.contents.map((part) => ({
        ...part,
        names: (part.translations as Translated<{ names: string[] }>)?.[language]?.names ?? part.names,
        entries: part.entries.map((piece) => {
          const shown = (piece.translations as Translated<{ name: string | null; summary: string | null; descriptionHtml: string | null }>)?.[language];

          return over(piece, shown);
        }),
      })),
    },
  };
}

/** The further languages a package is described in. */
export function packageLanguages(entry: Pick<MarketplacePackage, "language" | "translations">): MarketplacePackage["language"][] {
  return (Object.keys(entry.translations) as MarketplacePackage["language"][]).filter((code) => code !== entry.language).sort();
}

/** The viewer's language, in which packages show their texts and content where translated. */
export function usePackageLanguage(): ComputedRef<string> {
  const { locale } = useAppI18n();

  return computed(() => String(locale.value));
}
