import { useAppI18n } from "@/core/i18n";
import { aroundName, NAME_MARK } from "@/core/i18n/nameInSentence";

/** What an entry tells about where it came from. */
type EntrySource = {
  source: string;
  note?: string | null;
  reversesEntryId: string | null;
  causedBy: { name: string } | null;
  sourceKey?: string | null;
  sourceAsset?: { name: string } | null;
};

/**
 * Where a change came from, in words: a taking back, a share over a faction or district, a quest
 * reaching an outcome ("Quest „X“ abgeschlossen"), or the source's name.
 */
export function useEntrySource() {
  const { t } = useAppI18n();

  const sourceOf = (entry: EntrySource): string => {
    if (entry.reversesEntryId) return t("reputation.sources.REVERSAL");
    if (entry.causedBy) return t("reputation.sources.shareFrom", { name: entry.causedBy.name });
    if (entry.source === "QUEST") {
      const name = entry.sourceAsset?.name ?? t("common.reference.unknown");
      return entry.sourceKey?.endsWith(":FAILED")
        ? t("reputation.sources.questFailed", { name })
        : t("reputation.sources.questCompleted", { name });
    }
    // i18n-dynamic: reputation.sources.*
    return t(`reputation.sources.${entry.source as "MANUAL"}`);
  };

  /**
   * The same text split around the name of the content that booked it (a quest), so the name can
   * open it; null when the source names no content.
   */
  sourceOf.aroundSource = (entry: EntrySource): { before: string; after: string } | null => {
    if (entry.reversesEntryId || entry.causedBy || entry.source !== "QUEST" || !entry.sourceAsset) return null;
    return aroundName(
      entry.sourceKey?.endsWith(":FAILED")
        ? t("reputation.sources.questFailed", { name: NAME_MARK })
        : t("reputation.sources.questCompleted", { name: NAME_MARK }),
    );
  };
  return sourceOf;
}
