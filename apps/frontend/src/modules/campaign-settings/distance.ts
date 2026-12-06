import { computed } from "vue";

import { useCurrentCampaign } from "@/core/campaign/campaign";
import { useCampaignQuery } from "@/core/campaign/campaignQuery";
import { useAppI18n } from "@/core/i18n";
import { useFormat } from "@/core/i18n/format";
import { numberOf } from "@/core/ui/formRows";

import { settingsQuery } from "./queries";

/**
 * Distances of the open campaign (setting `units.distance`). Content always stores feet as the
 * rules print them; with metres the app shows and takes metres at the table's rate of 5 feet =
 * 1.5 m (1 mile = 1.5 km), so whole feet convert back without loss.
 */
export type DistanceUnit = "FEET" | "METRES";

/** Metres for whole feet, to one decimal (30 → 9, 25 → 7.5). */
export const metresOfFeet = (feet: number): number => Math.round(feet * 3) / 10;
/** Whole feet for metres as the table counts them (9 → 30, 9.5 → 32). */
export const feetOfMetres = (metres: number): number => Math.round((metres * 10) / 3);

export function useDistance() {
  const { t } = useAppI18n();
  const { number } = useFormat();
  const { campaignId } = useCurrentCampaign();
  const settings = useCampaignQuery(campaignId, settingsQuery);
  const unit = computed<DistanceUnit>(() => settings.data.value?.units.distance ?? "FEET");
  const metres = computed(() => unit.value === "METRES");

  /** The unit's short name for field suffixes and values ("Fuß", "m"). */
  const suffix = computed(() => (metres.value ? t("campaign-settings.units.metresShort") : t("campaign-settings.units.feetShort")));

  /** A distance stored in feet, in the campaign's unit ("30 Fuß", "9 m"). */
  function format(feet: number): string {
    return metres.value
      ? t("campaign-settings.units.metres", { count: number(metresOfFeet(feet)) })
      : t("campaign-settings.units.feet", feet, { count: number(feet) });
  }

  /** A distance stored in miles, in the campaign's unit ("2 Meilen", "3 km"). */
  function formatMiles(miles: number): string {
    return metres.value
      ? t("campaign-settings.units.kilometres", { count: number(Math.round(miles * 15) / 10) })
      : t("campaign-settings.units.miles", miles, { count: number(miles) });
  }

  /** The text an input shows for feet stored as text (the editors' forms keep feet). */
  function inputOf(feetText: string): string {
    const feet = numberOf(feetText);
    if (!metres.value || feet === null || !Number.isFinite(feet)) return feetText;
    return String(metresOfFeet(feet)).replace(".", t("campaign-settings.units.decimalSeparator"));
  }

  /** What the form keeps for a typed value: feet as text; what isn't a number stays as typed (the form's checks name it). */
  function feetTextOf(input: string): string {
    const value = numberOf(input);
    if (!metres.value || value === null || !Number.isFinite(value)) return input;
    return String(feetOfMetres(value));
  }

  return { unit, metres, suffix, format, formatMiles, inputOf, feetTextOf };
}
