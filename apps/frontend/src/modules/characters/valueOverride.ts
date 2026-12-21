import { computed, type Ref } from "vue";

import { useCurrentCampaign } from "@/core/campaign/campaign";
import { useAppI18n } from "@/core/i18n";
import { useFormat } from "@/core/i18n/format";
import { editValues } from "@/core/ui/valueEditor";
import { feetOfMetres, metresOfFeet, useDistance } from "@/modules/campaign-settings/distance";

import type { FullCharacter, SheetValue } from "./api";
import { signed } from "./build";
import { useCharacterPatch } from "./sheetEditing";

export type ValueRange = {
  min: number;
  max: number;
  step?: number;
  unit?: string;
  /** Between the stored number and the one shown and typed. */
  convert?: { toShown(stored: number): number; toStored(typed: number): number };
};

/** Changing the sheet's computed values in the value editor: an own number, or back to the computed one. */
export function useValueOverride(character: Ref<FullCharacter>) {
  const { t } = useAppI18n();
  const { number } = useFormat();
  const distance = useDistance();
  const { campaignId } = useCurrentCampaign();
  const editing = useCharacterPatch(campaignId, character);

  const ranges = computed((): Record<string, ValueRange> => ({
    armorClass: { min: 0, max: 50 },
    maxHitPoints: { min: 1, max: 9999 },
    initiative: { min: -20, max: 30 },
    // Speeds are stored in feet and typed in the campaign's unit.
    speed: distance.metres.value
      ? { min: 0, max: metresOfFeet(500), step: 1.5, unit: distance.suffix.value, convert: { toShown: metresOfFeet, toStored: feetOfMetres } }
      : { min: 0, max: 500, unit: distance.suffix.value },
    proficiencyBonus: { min: 0, max: 20 },
    passivePerception: { min: 0, max: 50 },
  }));
  const shown = (key: string, value: number) =>
    key === "speed" ? distance.format(value) : key === "initiative" || key === "proficiencyBonus" ? signed(value) : String(value);

  function edit(anchor: HTMLElement, title: string, value: SheetValue, save: (value: number | null) => Promise<void>, range: ValueRange): void {
    const { convert, ...limits } = range;
    const toShown = convert?.toShown ?? ((stored: number) => stored);
    const toStored = convert?.toStored ?? ((typed: number) => typed);
    const computedText = number(toShown(value.computed));
    editValues(anchor, {
      title,
      hint: t("characters.sheet.computedHint", { value: computedText }),
      fields: [
        { key: "value", label: t("characters.sheet.ownValue"), type: "number", value: toShown(value.value), ...limits },
        { key: "computed", label: t("characters.sheet.useComputed", { value: computedText }), type: "toggle", value: !value.overridden },
      ],
      onSave: (values) => {
        const typed = toStored(Number(values.value));
        const computed = values.computed === true && (value.overridden || typed === value.value);
        return save(computed ? null : typed);
      },
    });
  }

  return { editing, ranges, shown, edit };
}
