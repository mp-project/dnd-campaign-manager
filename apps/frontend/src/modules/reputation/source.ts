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

/** The message of a booking by content: a quest or encounter reaching an outcome; null for other sources. */
function contentSourceKey(entry: EntrySource): "questCompleted" | "questFailed" | "encounterVictory" | "encounterDefeat" | null {
  if (entry.source === "QUEST") return entry.sourceKey?.endsWith(":FAILED") ? "questFailed" : "questCompleted";
  if (entry.source === "ENCOUNTER") return entry.sourceKey === "DEFEAT" ? "encounterDefeat" : "encounterVictory";
  return null;
}

/**
 * Where a change came from, in words: a taking back, a share over a faction or district, a quest or
 * encounter reaching an outcome ("Quest „X“ abgeschlossen", "Encounter „X“: Sieg"), or the source's name.
 */
export function useEntrySource() {
  const { t } = useAppI18n();

  const sourceOf = (entry: EntrySource): string => {
    if (entry.reversesEntryId) return t("reputation.sources.REVERSAL");
    if (entry.causedBy) return t("reputation.sources.shareFrom", { name: entry.causedBy.name });
    const content = contentSourceKey(entry);
    // i18n-dynamic: reputation.sources.*
    if (content) return t(`reputation.sources.${content}`, { name: entry.sourceAsset?.name ?? t("common.reference.unknown") });
    return t(`reputation.sources.${entry.source as "MANUAL"}`);
  };

  /**
   * The same text split around the name of the content that booked it (a quest or encounter), so
   * the name can open it; null when the source names no content.
   */
  sourceOf.aroundSource = (entry: EntrySource): { before: string; after: string } | null => {
    const content = contentSourceKey(entry);
    if (entry.reversesEntryId || entry.causedBy || !content || !entry.sourceAsset) return null;
    // i18n-dynamic: reputation.sources.*
    return aroundName(t(`reputation.sources.${content}`, { name: NAME_MARK }));
  };
  return sourceOf;
}
