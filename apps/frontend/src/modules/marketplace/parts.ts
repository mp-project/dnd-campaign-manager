import { useAppI18n } from "@/core/i18n";
import { useFormat } from "@/core/i18n/format";
import { EXPORT_AREAS } from "@/modules/import-export/model";

const KNOWN_FILES: ReadonlySet<string> = new Set(EXPORT_AREAS.flatMap((area) => area.files));

/** A kind of content a package holds with its count ("3 Orte"); a kind this app doesn't know reads as content. */
export function usePartLabel() {
  const { t } = useAppI18n();
  const format = useFormat();

  return (file: string, count: number): string =>
    // i18n-dynamic: import-export.files.*
    KNOWN_FILES.has(file)
      ? t(`import-export.files.${file}` as never, count, { count: format.number(count) })
      : t("marketplace.dialog.otherContent", count, { count: format.number(count) });
}
