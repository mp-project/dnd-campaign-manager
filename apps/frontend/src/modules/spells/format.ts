import { useAppI18n } from "@/core/i18n";
import { useFormat } from "@/core/i18n/format";

import type { SpellListItem } from "./api";

type Timing = Pick<
  SpellListItem,
  | "level"
  | "castingTimeType"
  | "castingTimeAmount"
  | "rangeType"
  | "rangeDistance"
  | "rangeUnit"
  | "durationType"
  | "durationAmount"
  | "durationUnit"
  | "requiresConcentration"
  | "componentVerbal"
  | "componentSomatic"
  | "componentMaterial"
>;

/** Texts of a spell's values shared by list and dialog (level, casting time, range, duration, components). */
export function useSpellFormat() {
  const { t } = useAppI18n();
  const { number } = useFormat();

  // i18n-dynamic: spells.castingTimes.*, spells.ranges.*, spells.rangeUnits.*, spells.durations.*, spells.durationUnits.*
  const duration = (spell: Timing) => {
    if (spell.durationType !== "TIMED" || !spell.durationUnit) return t(`spells.durations.${spell.durationType}`);
    const amount = spell.durationAmount ?? 1;
    return t(`spells.durationUnits.${spell.durationUnit}`, amount, { count: number(amount) });
  };

  return {
    level: (level: number) => (level === 0 ? t("spells.levels.cantrip") : t("spells.levels.level", { level })),
    /** The level as a short badge: "T" for cantrips, else the number. */
    levelShort: (level: number) => (level === 0 ? t("spells.levels.cantripShort") : String(level)),
    castingTime: (spell: Timing) =>
      spell.castingTimeType === "MINUTE" || spell.castingTimeType === "HOUR"
        ? t(`spells.castingTimes.${spell.castingTimeType}`, spell.castingTimeAmount, { count: number(spell.castingTimeAmount) })
        : t(`spells.castingTimes.${spell.castingTimeType}`),
    range: (spell: Timing) =>
      spell.rangeType === "DISTANCE" && spell.rangeDistance !== null && spell.rangeUnit
        ? t(`spells.rangeUnits.${spell.rangeUnit}`, spell.rangeDistance, { count: number(spell.rangeDistance) })
        : t(`spells.ranges.${spell.rangeType}`),
    duration,
    /** The duration with concentration in front, as in the rules ("Konzentration, bis zu 1 Minute"). */
    fullDuration: (spell: Timing) =>
      spell.requiresConcentration ? t("spells.concentrationUpTo", { duration: duration(spell) }) : duration(spell),
    components: (spell: Timing) =>
      [
        spell.componentVerbal && t("spells.components.VERBAL"),
        spell.componentSomatic && t("spells.components.SOMATIC"),
        spell.componentMaterial && t("spells.components.MATERIAL"),
      ]
        .filter(Boolean)
        .join(", ") || "–",
  };
}
