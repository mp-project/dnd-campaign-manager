import { useQueryClient } from "@tanstack/vue-query";
import { ref } from "vue";
import { isNavigationFailure, useRoute, useRouter } from "vue-router";

import { errorMessageKey } from "@/core/api/errors";
import { useCurrentCampaign } from "@/core/campaign/campaign";
import { useAppI18n } from "@/core/i18n";
import { useToast } from "@/core/ui/toast";
import { templateKey } from "@/modules/guides/templates/catalog";
import { readTemplate, TemplateReadError } from "@/modules/guides/templates/readTemplate";
import { locationsQuery } from "@/modules/locations/queries";
import { listSpeciesCatalog } from "@/modules/species/api";

import { npcFormFromTemplate, type NpcTemplateDraft } from "./npcTemplate";

const SPECIES_MATCHES = 50;

let waiting: NpcTemplateDraft | null = null;

/** What a sheet left for the editor that opens now, once. */
export function takeNpcTemplateDraft(): NpcTemplateDraft | null {
  const draft = waiting;
  waiting = null;
  return draft;
}

/** Reads a filled NPC sheet and opens the editor of a new person with its values; nothing is saved yet. */
export function useNpcTemplateImport() {
  const { t } = useAppI18n();
  const { campaignId } = useCurrentCampaign();
  const queryClient = useQueryClient();
  const route = useRoute();
  const router = useRouter();
  const toast = useToast();
  const busy = ref(false);

  async function draftOf(campaign: string, file: File): Promise<NpcTemplateDraft> {
    const { id, values } = await readTemplate(file);
    if (id !== "npc") throw new OtherTemplateError(t(templateKey(id, "name")));
    const kind = values.get("person.species");
    const [places, species] = await Promise.all([
      queryClient.fetchQuery(locationsQuery(campaign)),
      kind ? listSpeciesCatalog(campaign, { search: kind, status: "ACTIVE", limit: SPECIES_MATCHES }) : null,
    ]);
    return npcFormFromTemplate(values, {
      places,
      species: species?.data ?? [],
      headings: {
        wants: t("npcs.template.headings.wants"),
        offers: t("npcs.template.headings.offers"),
        otherwise: t("npcs.template.headings.otherwise"),
        connections: t("npcs.template.headings.connections"),
        notes: t("npcs.template.headings.notes"),
      },
    });
  }

  function problemOf(error: unknown): string {
    if (error instanceof OtherTemplateError) return t("npcs.template.errors.other", { template: error.template });
    // i18n-dynamic: npcs.template.errors.*
    if (error instanceof TemplateReadError) return t(`npcs.template.errors.${error.problem}`);
    return t(errorMessageKey(error));
  }

  /** An editor already open for a new person is left first, so it can ask about unsaved input. */
  async function open(file: File): Promise<void> {
    const campaign = campaignId.value;
    if (!campaign || busy.value) return;
    busy.value = true;
    try {
      const draft = await draftOf(campaign, file);
      const place = { params: { campaign: route.params.campaign }, query: route.query };
      if (route.name === "campaign-npcs-new" && isNavigationFailure(await router.push({ name: "campaign-npcs", ...place }))) return;
      waiting = draft;
      if (isNavigationFailure(await router.push({ name: "campaign-npcs-new", ...place }))) waiting = null;
    } catch (error) {
      toast.show(problemOf(error), { tone: "danger" });
    } finally {
      busy.value = false;
    }
  }

  return { busy, open };
}

/** The file is another of our templates. */
class OtherTemplateError extends Error {
  constructor(readonly template: string) {
    super(template);
  }
}
