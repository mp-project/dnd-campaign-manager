import { useRoute } from "vue-router";

import type { DropdownItem } from "@/components/base/DropdownMenu.vue";
import { useCurrentCampaign } from "@/core/campaign/campaign";
import { useAppI18n } from "@/core/i18n";
import { useCan } from "@/core/permissions/useCan";

/**
 * „Im Marktplatz veröffentlichen“ and „In Bibliothek speichern“ for the game master who owns the open
 * campaign (`marketplace.publish`, also while it is read-only; in a workbench administrators, only publishing): opens publishing (or saving into the
 * library, `route` `library-save`) with the campaign and the content preset, closing leads back to the
 * page it came from.
 */
export function usePublishAction() {
  const { t } = useAppI18n();
  const { can } = useCan();
  const route = useRoute();
  const { campaign } = useCurrentCampaign();

  const available = () => campaign.value !== null && can("marketplace.publish");
  const target = (query: Record<string, string>, name: "marketplace-publish" | "library-save" = "marketplace-publish") => ({
    name,
    query: { kampagne: campaign.value?.id ?? "", zurueck: route.fullPath, ...query },
  });

  return {
    available,
    target,
    /** The menu entries of one piece of content (none for others than the owner), to put after pinning. */
    menuItems: (content: { assetId: string }): DropdownItem[] =>
      available()
        ? [
            { label: t("marketplace.publish.menu"), icon: "nav-marketplace", to: target({ inhalt: content.assetId }), track: "marketplace.publish.fromList" },
            // A workbench's packages are official and public: they never go into a library.
            ...(campaign.value?.kind === "WORKBENCH"
              ? []
              : [
                  {
                    label: t("marketplace.library.menu"),
                    icon: "nav-bibliothek" as const,
                    to: target({ inhalt: content.assetId }, "library-save"),
                    track: "marketplace.library.fromList",
                  },
                ]),
          ]
        : [],
  };
}
