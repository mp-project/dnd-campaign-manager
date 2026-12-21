import { useQuery } from "@tanstack/vue-query";
import { useRoute } from "vue-router";

import type { DropdownItem } from "@/components/base/DropdownMenu.vue";
import { useCurrentCampaign } from "@/core/campaign/campaign";
import { myLibraryQuery } from "@/core/campaign/library";
import { useAppI18n } from "@/core/i18n";
import { useCan } from "@/core/permissions/useCan";

import { openLibraryCopy } from "@/core/campaign/libraryCopyRequest";
import { useLibrarySave } from "./libraryCopy";

/**
 * The list menus' ways out of a campaign or the library, for one piece of content:
 * - in a campaign the game master who owns it (`marketplace.publish`, also while it is read-only;
 *   in a workbench administrators, only publishing): „Im Marktplatz veröffentlichen“ (the publishing
 *   drawer with the campaign and the content preset, closing leads back) and „In Bibliothek
 *   speichern“ (copies the content into the account's library, an import there);
 * - in the library: „In Kampagne kopieren“ (the library copy dialog) and „Im Marktplatz
 *   veröffentlichen“.
 */
export function usePublishAction() {
  const { t } = useAppI18n();
  const { can } = useCan();
  const route = useRoute();
  const { campaign } = useCurrentCampaign();
  const save = useLibrarySave();
  const library = useQuery(myLibraryQuery);

  const inLibrary = () => campaign.value?.kind === "LIBRARY";
  const available = () => campaign.value !== null && can("marketplace.publish");
  const target = (query: Record<string, string>, name: "marketplace-publish" | "library-save" = "marketplace-publish") => ({
    name,
    query: { kampagne: campaign.value?.id ?? library.data.value?.id ?? "", zurueck: route.fullPath, ...query },
  });

  return {
    available: () => available() && !inLibrary(),
    target,
    /** The menu entries of one piece of content (none for others than the owner), to put after pinning. */
    menuItems: (content: { assetId: string; name?: string }): DropdownItem[] => {
      if (!available()) return [];
      const publish: DropdownItem = {
        label: t("marketplace.publish.menu"),
        icon: "nav-marketplace",
        to: target({ inhalt: content.assetId }),
        track: "marketplace.publish.fromList",
      };

      // The official library's packages are official and public: no copies into campaigns from there.
      if (inLibrary() && campaign.value?.isOwner === false) return [publish];
      if (inLibrary()) {
        return [
          {
            label: t("marketplace.libraryCopy.menu"),
            icon: "aktion-import",
            action: () => openLibraryCopy({ mode: "toCampaign", assetIds: [content.assetId], title: content.name ?? "" }),
            track: "marketplace.libraryCopy.fromList",
          },
          publish,
        ];
      }
      // Packages of a workbench or an official campaign are official and public: nothing of it goes into a library.
      if (campaign.value?.kind === "WORKBENCH" || campaign.value?.kind === "OFFICIAL") return [publish];
      return [
        publish,
        {
          label: t("marketplace.library.menu"),
          icon: "nav-bibliothek",
          action: () => save.mutate({ campaignId: campaign.value?.id ?? "", assetIds: [content.assetId] }),
          track: "marketplace.library.fromList",
        },
      ];
    },
  };
}
