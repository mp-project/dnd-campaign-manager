import { useCampaignEdition } from "@/core/campaign/campaign";
import { useEditionI18n } from "@/core/i18n";

/**
 * Texts of this module in the wording of the campaign's rule edition: 2014 rulesets say "Volk"/
 * "Race" (`species.editions.2014.*`), the others "Spezies"/"Species".
 */
export function useSpeciesI18n() {
  const edition = useCampaignEdition();
  return useEditionI18n(() => edition.value);
}
