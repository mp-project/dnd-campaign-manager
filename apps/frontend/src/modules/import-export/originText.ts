import type { IconName } from "@/components/base/iconNames";
import { useAppI18n } from "@/core/i18n";

import type { ContentOrigin } from "./api";

type Source = ContentOrigin["source"];

/** The sign of where content came from: the official content, the account's library or a marketplace package. */
export function sourceIcon(source: Source): IconName {
  if (source.kind === "OFFICIAL") return "nav-regelwerk";
  return source.library ? "nav-bibliothek" : "nav-marketplace";
}

/** Texts of taken-over content's origin: `from` names package and version, `full` adds a change in the campaign. */
export function useOriginText() {
  const { t } = useAppI18n();

  function from(origin: ContentOrigin): string {
    const params = { source: origin.source.title, version: origin.versionLabel ?? "" };
    const [withVersion, without] =
      origin.source.kind === "OFFICIAL"
        ? (["import-export.origin.fromOfficialVersion", "import-export.origin.fromOfficial"] as const)
        : origin.source.library
          ? (["import-export.origin.fromLibraryVersion", "import-export.origin.fromLibrary"] as const)
          : origin.source.official
            ? (["import-export.origin.fromOfficialPackageVersion", "import-export.origin.fromOfficialPackage"] as const)
            : (["import-export.origin.fromPackageVersion", "import-export.origin.fromPackage"] as const);

    return t(origin.versionLabel ? withVersion : without, params);
  }

  return {
    from,
    full: (origin: ContentOrigin): string => (origin.changed ? `${from(origin)} · ${t("import-export.origin.changed")}` : from(origin)),
  };
}
