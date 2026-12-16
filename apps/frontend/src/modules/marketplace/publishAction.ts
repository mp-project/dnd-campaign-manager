import { useRoute } from "vue-router";

import type { DropdownItem } from "@/components/base/DropdownMenu.vue";
import { useCurrentCampaign } from "@/core/campaign/campaign";
import { useAppI18n } from "@/core/i18n";
import { useCan } from "@/core/permissions/useCan";

/**
 * „Im Marktplatz veröffentlichen“ for the game master who owns the open campaign (`marketplace.publish`,
 * also while it is read-only): opens publishing with the campaign and the content preset, closing leads
 * back to the page it came from. `campaignItem` publishes the whole campaign (settings › Daten).
 */
export function usePublishAction() {
  const { t } = useAppI18n();
  const { can } = useCan();
  const route = useRoute();
  const { campaign } = useCurrentCampaign();

  const available = () => campaign.value !== null && can("marketplace.publish");
  const target = (query: Record<string, string>) => ({
    name: "marketplace-publish",
    query: { kampagne: campaign.value?.id ?? "", zurueck: route.fullPath, ...query },
  });

  return {
    available,
    target,
    /** The menu entry of one piece of content (none for others than the owner), to put after pinning. */
    menuItems: (content: { assetId: string }): DropdownItem[] =>
      available()
        ? [{ label: t("marketplace.publish.menu"), icon: "nav-marketplace", to: target({ inhalt: content.assetId }), track: "marketplace.publish.fromList" }]
        : [],
  };
}
