import { type MaybeRefOrGetter, toValue } from "vue";

import { useContentReferences } from "@/core/content/references";
import { useAppI18n } from "@/core/i18n";
import { useFormat } from "@/core/i18n/format";
import { aroundName, NAME_MARK } from "@/core/i18n/nameInSentence";
import { useRuleLabels } from "@/core/rules/ruleLabels";

import { useReputationPoints } from "@/modules/reputation/points";

import type { ChronicleEntry } from "./api";

/** Params naming content besides the subject; their names are looked up with the subject's. */
const NAMED_PARAMS = ["itemAssetId", "toAssetId", "characterAssetId", "spellAssetId", "classAssetId", "sourceAssetId"] as const;

const text = (value: unknown): string => (typeof value === "string" ? value : "");
const count = (value: unknown): number => (typeof value === "number" ? value : 0);

/** A recorded entry as a sentence: the text before and after its subject, which opens where it may. */
export type ChronicleSentence = {
  before: string;
  after: string;
  /** Null: the sentence names no subject. */
  subject: { name: string; open: (() => void) | null } | null;
};

/**
 * The sentences of recorded entries in the reader's language (`chronicle.codes.*`), naming content
 * by its current name as far as the reader knows it (else "unknown content"), never by an id.
 */
export function useChronicleSentences(campaignId: MaybeRefOrGetter<string | null>, entries: MaybeRefOrGetter<readonly ChronicleEntry[]>) {
  // i18n-dynamic: chronicle.codes.*, npcs.attitudes.*, reputation.tiers.*
  const { t } = useAppI18n();
  const format = useFormat();
  const reputationPoints = useReputationPoints();
  const rules = useRuleLabels();
  const references = useContentReferences(campaignId, () =>
    toValue(entries).flatMap((entry) => [
      entry.subjectAssetId,
      ...NAMED_PARAMS.map((key) => text(entry.params[key]) || null),
    ]),
  );
  const named = (id: unknown) => references.inlineNameOf(text(id) || null);
  const signed = (value: number) => `${value > 0 ? "+" : ""}${format.number(value)}`;

  /** The sentence's key and values; `{name}` stands for the subject. */
  function partsOf(entry: ChronicleEntry): { key: string; values: Record<string, string> } {
    const p = entry.params;
    const hitPoints = { hitPoints: format.number(count(p.hitPoints)), maxHitPoints: format.number(count(p.maxHitPoints)) };

    switch (entry.code) {
      case "quest.state":
        return { key: `chronicle.codes.quest.${text(p.state)}`, values: { run: format.number(count(p.run)) } };
      case "encounter.state":
        return p.state === "COMPLETED" && p.outcome
          ? { key: `chronicle.codes.encounter.outcome.${text(p.outcome)}`, values: {} }
          : { key: `chronicle.codes.encounter.${text(p.state)}`, values: {} };
      case "character.experience":
        return {
          key: count(p.amount) < 0 ? "chronicle.codes.character.experienceLost" : "chronicle.codes.character.experience",
          values: { amount: format.number(Math.abs(count(p.amount))), total: format.number(count(p.total)) },
        };
      case "character.milestone":
        return { key: "chronicle.codes.character.milestone", values: { level: format.number(count(p.level)) } };
      case "character.level":
        return {
          key: "chronicle.codes.character.level",
          values: { level: format.number(count(p.level)), className: named(p.classAssetId), classLevel: format.number(count(p.classLevel)) },
        };
      case "character.state":
        return stateParts(entry, hitPoints);
      case "item.given":
        return {
          key: "chronicle.codes.item.given",
          values: { quantity: format.number(count(p.quantity) || 1), item: named(p.itemAssetId), to: named(p.toAssetId) },
        };
      case "reputation.entry":
        return {
          key: p.reversal ? "chronicle.codes.reputation.reversal" : "chronicle.codes.reputation.entry",
          values: {
            delta: reputationPoints(count(p.delta)),
            points: signed(count(p.pointsAfter)),
            tier: t(`reputation.tiers.${text(p.tier)}` as never),
          },
        };
      case "content.shared":
        return { key: p.temporary ? "chronicle.codes.content.sharedTemporary" : "chronicle.codes.content.shared", values: {} };
      case "content.secretRevealed":
        return { key: "chronicle.codes.content.secretRevealed", values: {} };
      case "scene.entered":
        return { key: "chronicle.codes.scene.entered", values: {} };
      case "location.entered":
        return p.characterAssetId && !p.whole
          ? { key: "chronicle.codes.location.entered", values: { character: named(p.characterAssetId) } }
          : { key: p.whole ? "chronicle.codes.location.group" : "chronicle.codes.location.some", values: { count: format.number(count(p.count)) } };
      case "npc.attitude":
        return {
          key: "chronicle.codes.npc.attitude",
          values: { from: t(`npcs.attitudes.${text(p.from)}` as never), to: t(`npcs.attitudes.${text(p.to)}` as never) },
        };
      default:
        return { key: "chronicle.codes.unknown", values: {} };
    }
  }

  function stateParts(entry: ChronicleEntry, hitPoints: Record<string, string>): { key: string; values: Record<string, string> } {
    const p = entry.params;
    if (p.dead === true && (p.action === "DAMAGE" || p.action === "DEATH_SAVE")) {
      return { key: "chronicle.codes.character.dead", values: {} };
    }
    switch (p.action) {
      case "DAMAGE":
      case "HEAL":
        return { key: `chronicle.codes.character.${text(p.action)}`, values: { amount: format.number(count(p.amount)), ...hitPoints } };
      case "DEATH_SAVE":
        return { key: `chronicle.codes.character.deathSave.${text(p.result)}`, values: {} };
      case "CONDITION":
        return {
          key: p.active ? "chronicle.codes.character.conditionOn" : "chronicle.codes.character.conditionOff",
          values: { condition: rules.condition(text(p.condition)) },
        };
      case "EXHAUSTION":
        return { key: "chronicle.codes.character.EXHAUSTION", values: { level: format.number(count(p.level)) } };
      case "CAST_SPELL":
        return {
          key: p.slot ? "chronicle.codes.character.castSpellSlot" : "chronicle.codes.character.castSpell",
          values: { spell: named(p.spellAssetId), slot: p.slot === "PACT" ? t("chronicle.codes.character.pactSlot") : text(p.slot) },
        };
      case "STABILIZE":
      case "SHORT_REST":
      case "LONG_REST":
        return { key: `chronicle.codes.character.${text(p.action)}`, values: hitPoints };
      default:
        return { key: "chronicle.codes.unknown", values: {} };
    }
  }

  function sentenceOf(entry: ChronicleEntry): ChronicleSentence {
    const { key, values } = partsOf(entry);
    const { before, after } = aroundName(t(key as never, { ...values, name: NAME_MARK }));
    return { before, after, subject: subjectOf(entry) };
  }

  /** What an entry is about, by its current name; null without one. */
  function subjectOf({ subjectAssetId }: ChronicleEntry): ChronicleSentence["subject"] {
    return subjectAssetId ? { name: references.inlineNameOf(subjectAssetId), open: references.openerOf(subjectAssetId) } : null;
  }

  /**
   * The entry as one line of Markdown for a protocol: a recorded one its sentence with the subject
   * as mention (current name, opening where the reader may), a written one its text.
   */
  function markdownOf(entry: ChronicleEntry): string {
    if (!entry.code) return (entry.text ?? "").trim().replace(/\n+/g, "\n  ");
    const { before, after, subject } = sentenceOf(entry);
    const state = entry.subjectAssetId ? references.get(entry.subjectAssetId) : undefined;
    const name = state?.available
      ? `@[${state.name.replace(/[[\]]/g, "")}](${state.assetType.toLowerCase()}:${state.id})`
      : (subject?.name ?? "");
    return `${before}${name}${after}`;
  }

  return { sentenceOf, subjectOf, markdownOf };
}
