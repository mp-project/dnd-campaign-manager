import { useAppI18n } from "@/core/i18n";

import type { ContentOrigin } from "./api";

/** Texts of taken-over content's origin: `from` names package and version, `full` adds a change in the campaign. */
export function useOriginText() {
  const { t } = useAppI18n();

  function from(origin: ContentOrigin): string {
    const params = { source: origin.source.title, version: origin.versionLabel ?? "" };
    const official = origin.source.kind === "OFFICIAL";

    return origin.versionLabel
      ? t(official ? "import-export.origin.fromOfficialVersion" : "import-export.origin.fromPackageVersion", params)
      : t(official ? "import-export.origin.fromOfficial" : "import-export.origin.fromPackage", params);
  }

  return {
    from,
    full: (origin: ContentOrigin): string => (origin.changed ? `${from(origin)} · ${t("import-export.origin.changed")}` : from(origin)),
  };
}
