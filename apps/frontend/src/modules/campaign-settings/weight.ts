import { computed } from "vue";

import { useCurrentCampaign } from "@/core/campaign/campaign";
import { useCampaignQuery } from "@/core/campaign/campaignQuery";
import { useAppI18n } from "@/core/i18n";
import { useFormat } from "@/core/i18n/format";
import { numberOf } from "@/core/ui/formRows";

import { settingsQuery } from "./queries";

/** Kilograms for pounds at the table's rate of 1 pound = 0.5 kg. */
const kilogramsOfPounds = (pounds: number): number => pounds / 2;
/** Pounds for kilograms, to the two decimals the content stores. */
const poundsOfKilograms = (kilograms: number): number => Math.round(kilograms * 200) / 100;

/**
 * Weights of the open campaign (setting `units.weight`). Content always stores pounds as the rules
 * print them; with kilograms the app shows and takes kilograms.
 */
export function useWeight() {
  const { t } = useAppI18n();
  const { number } = useFormat();
  const { campaignId } = useCurrentCampaign();
  const settings = useCampaignQuery(campaignId, settingsQuery);
  const unit = computed(() => settings.data.value?.units.weight ?? "POUNDS");
  const metric = computed(() => unit.value === "KILOGRAMS");

  /** The unit's short name for field suffixes ("Pfd.", "kg"). */
  const suffix = computed(() => (metric.value ? t("campaign-settings.units.kilogramsShort") : t("campaign-settings.units.poundsShort")));

  /** A weight stored in pounds, in the campaign's unit ("3 Pfd.", "1,5 kg"). */
  function format(pounds: number): string {
    return metric.value
      ? t("campaign-settings.units.kilograms", { count: number(kilogramsOfPounds(pounds)) })
      : t("campaign-settings.units.pounds", { count: number(pounds) });
  }

  /** The text an input shows for pounds stored as text (the editors' forms keep pounds). */
  function inputOf(poundsText: string): string {
    const pounds = numberOf(poundsText);
    if (!metric.value || pounds === null || !Number.isFinite(pounds)) return poundsText;
    return String(kilogramsOfPounds(pounds)).replace(".", t("campaign-settings.units.decimalSeparator"));
  }

  /** What the form keeps for a typed value: pounds as text; what isn't a number stays as typed (the form's checks name it). */
  function storedOf(input: string): string {
    const value = numberOf(input);
    if (!metric.value || value === null || !Number.isFinite(value)) return input;
    return String(poundsOfKilograms(value));
  }

  return { unit, suffix, format, inputOf, storedOf };
}
