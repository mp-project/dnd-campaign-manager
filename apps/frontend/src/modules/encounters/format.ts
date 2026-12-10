import { useAppI18n } from "@/core/i18n";
import { useFormat } from "@/core/i18n/format";
import { useRuleLabels } from "@/core/rules/ruleLabels";

import type { EncounterDifficulty, EncounterListItem, EncounterOutcome, EncounterRating, EncounterState, FullEncounter } from "./api";

type Rewards = FullEncounter["rewards"];
type Method = EncounterDifficulty["method"];

/** Texts of an encounter's values: states, difficulty, reward, dice, the group. */
export function useEncounterFormat() {
  const { t } = useAppI18n();
  const format = useFormat();
  const rules = useRuleLabels();

  // i18n-dynamic: encounters.states.*, encounters.outcomes.*, encounters.targets.*, encounters.difficulty.DMG_2014.*, encounters.difficulty.DMG_2024.*
  /** Where it stands: a completed encounter by its outcome ("Sieg"). */
  const state = (encounter: { state: EncounterState; outcome: EncounterOutcome | null }) =>
    encounter.state === "COMPLETED" && encounter.outcome ? t(`encounters.outcomes.${encounter.outcome}`) : t(`encounters.states.${encounter.state}`);

  /** A state to move to, as a menu entry ("Abschließen: Sieg"). */
  const target = (target: { state: EncounterState; outcome: EncounterOutcome | null }) =>
    target.state === "COMPLETED" && target.outcome
      ? t("encounters.actions.complete", { outcome: t(`encounters.outcomes.${target.outcome}`) })
      : t(`encounters.targets.${target.state as Exclude<EncounterState, "COMPLETED">}`);

  /** A difficulty in the words of the method's edition (2014 "Tödlich", 2024 "Über hoch"). */
  const difficulty = (method: Method, rating: EncounterRating) => t(`encounters.difficulty.${method}.${rating}`);

  const experience = (amount: number) => t("encounters.format.experience", { amount: format.number(amount) });

  /** A number or dice as written ("2d6 x 10" → "2W6 × 10"). */
  const quantity = (value: string) =>
    value.replace(/(\d*)d(\d+)/g, (_, count: string, faces: string) => rules.dice(count, faces)).replace(/\s*[x*×]\s*/g, " × ");

  const coins = (entry: Rewards["coins"][number]) => `${quantity(entry.amount)} ${rules.currency(entry.currency)}`;

  /** The reward in a few words for the list: experience, coins, the number of items, "more". */
  function rewardSummary(encounter: Extract<EncounterListItem, { view: "FULL" }>): string {
    const { rewards } = encounter;
    const parts = [
      ...(encounter.rewardExperience ? [experience(encounter.rewardExperience)] : []),
      ...rewards.coins.map(coins),
      ...(rewards.items.length ? [t("encounters.format.items", rewards.items.length, { count: rewards.items.length })] : []),
      ...(rewards.other ? [t("encounters.format.other")] : []),
    ];
    return parts.join(" · ");
  }

  /** The group the difficulty is computed for ("4 Charaktere der Stufe 3"). */
  const party = (value: { size: number; level: number }) => t("encounters.format.party", value.size, { count: value.size, level: value.level });

  /** Signed points of a reputation reward ("+10", "−5"). */
  const points = (value: number) => `${value > 0 ? "+" : value < 0 ? "−" : "±"}${format.number(Math.abs(value))}`;

  return { state, target, difficulty, experience, quantity, coins, rewardSummary, party, points };
}
