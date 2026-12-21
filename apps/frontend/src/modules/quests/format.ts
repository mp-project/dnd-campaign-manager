import { useAppI18n } from "@/core/i18n";
import { useFormat } from "@/core/i18n/format";
import { useRuleLabels } from "@/core/rules/ruleLabels";

import type { QuestListItem, QuestPrerequisite, QuestRef } from "./api";
import { refOf } from "./model";

type Rewards = QuestListItem["rewards"];

/** Texts of a quest's values: rewards, prerequisites, runs. */
export function useQuestFormat() {
  const { t } = useAppI18n();
  const format = useFormat();
  const rules = useRuleLabels();

  /** A named asset by current name; what the reader can't read is never told apart. */
  const nameOf = (references: readonly QuestRef[], assetId: string) => refOf(references, assetId)?.name ?? t("common.reference.unknownInline");

  const experience = (amount: number) => t("quests.format.experience", { amount: format.number(amount) });
  const coins = (entry: Rewards["coins"][number]) => `${format.number(entry.amount)} ${rules.currency(entry.currency)}`;

  /** The reward in a few words for the list: experience, coins, the number of items, "more". */
  function rewardSummary(rewards: Rewards): string {
    const parts = [
      ...(rewards.experience ? [experience(rewards.experience)] : []),
      ...rewards.coins.map(coins),
      ...(rewards.items.length ? [t("quests.format.items", rewards.items.length, { count: rewards.items.length })] : []),
      ...(rewards.other ? [t("quests.format.other")] : []),
    ];
    return parts.join(" · ");
  }

  /** One prerequisite as a sentence ("Ab Stufe 5", "Quest „X“ abgeschlossen"). */
  function prerequisite(entry: QuestPrerequisite, references: readonly QuestRef[]): string {
    switch (entry.kind) {
      case "LEVEL":
        return t("quests.prerequisites.LEVEL", { level: entry.level });
      case "QUEST":
        // i18n-dynamic: quests.states.*
        return t("quests.prerequisites.QUEST", { name: nameOf(references, entry.questAssetId), state: t(`quests.states.${entry.state}`) });
      case "ITEM":
        return t("quests.prerequisites.ITEM", { name: nameOf(references, entry.itemAssetId) });
      case "REPUTATION":
        return t("quests.prerequisites.REPUTATION", {
          name: nameOf(references, entry.subjectAssetId),
          points: `${entry.minPoints > 0 ? "+" : entry.minPoints < 0 ? "−" : "±"}${format.number(Math.abs(entry.minPoints))}`,
        });
      case "OTHER":
        return entry.text;
    }
  }

  /** "Durchlauf 2 von 3", "Durchlauf 2" without a limit. */
  const run = (quest: { run: number; maxRuns: number | null }) =>
    quest.maxRuns === null ? t("quests.format.run", { run: quest.run }) : t("quests.format.runOf", { run: quest.run, max: quest.maxRuns });

  /** Signed points of a reputation reward ("+10", "−5"). */
  const points = (value: number) => `${value > 0 ? "+" : value < 0 ? "−" : "±"}${format.number(Math.abs(value))}`;

  return { nameOf, experience, coins, rewardSummary, prerequisite, run, points };
}
