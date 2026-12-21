/**
 * What should follow a scene, in words ("Merker „Tor offen“ setzen", "Quest „Der alte Turm“ →
 * Abgeschlossen", "Ruf bei „Die Wache“ +5", "„Heiltrank“ ×2 aushändigen"), grouped by the outcome it
 * follows (`effectGroups`: every outcome in the scene's order, then "at every outcome"). Names come
 * from the scene's `references` and the campaign's flags; what can't be named shows as unknown.
 */
import { useAppI18n } from "@/core/i18n";
import type { CampaignFlag } from "@/modules/campaign-state/api";

import type { StorylineSection } from "./api";
import type { StorylineEffect } from "./sectionEditing";

export type EffectNames = {
  references: readonly Pick<StorylineSection["references"][number], "assetId" | "name">[];
  flags: readonly Pick<CampaignFlag, "id" | "name">[];
};

export type EffectGroup = { outcomeKey: string | null; label: string | null; effects: StorylineEffect[] };

/** The effects by the outcome they follow; outcomes without effects are left out. */
export function effectGroups(effects: readonly StorylineEffect[], outcomes: readonly { key: string; label: string }[]): EffectGroup[] {
  const groups: EffectGroup[] = outcomes.map((outcome) => ({
    outcomeKey: outcome.key,
    label: outcome.label,
    effects: effects.filter((effect) => effect.outcomeKey === outcome.key),
  }));
  groups.push({ outcomeKey: null, label: null, effects: effects.filter((effect) => effect.outcomeKey === null) });
  return groups.filter((group) => group.effects.length > 0);
}

export function useEffectText(names: () => EffectNames) {
  const { t } = useAppI18n();
  const quoted = (name: string) => t("storylines.conditions.quoted", { name });
  const unknown = () => t("common.reference.unknownInline");
  const assetName = (id: string) => {
    const reference = names().references.find((entry) => entry.assetId === id);
    return reference ? quoted(reference.name) : unknown();
  };

  function textOf(effect: StorylineEffect): string {
    switch (effect.type) {
      case "FLAG": {
        const flag = names().flags.find((entry) => entry.id === effect.flagId);
        const name = flag ? quoted(flag.name) : unknown();
        return effect.set ? t("storylines.effects.text.FLAG_SET", { flag: name }) : t("storylines.effects.text.FLAG_UNSET", { flag: name });
      }
      case "QUEST_STATE":
        // i18n-dynamic: quests.states.*
        return t("storylines.effects.text.QUEST_STATE", { quest: assetName(effect.questAssetId), state: t(`quests.states.${effect.state}`) });
      case "REPUTATION":
        return t("storylines.effects.text.REPUTATION", {
          subject: assetName(effect.subjectAssetId),
          delta: effect.delta > 0 ? `+${effect.delta}` : `−${Math.abs(effect.delta)}`,
        });
      case "ITEM":
        return t("storylines.effects.text.ITEM", { item: assetName(effect.itemAssetId), quantity: effect.quantity });
    }
  }

  return { textOf };
}
