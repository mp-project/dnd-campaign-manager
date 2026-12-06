import type { DropdownItem } from "@/components/base/DropdownMenu.vue";
import { usePinnedContent } from "@/core/content/pinnedContent";
import { useAppI18n } from "@/core/i18n";

/**
 * "Als Fenster anheften" for content of one kind, in list menus and dialog heads: offered where
 * pinned windows show (the pages of a campaign). Pinning what is pinned already shows its window.
 */
export function usePinAction(assetType: string) {
  const { t } = useAppI18n();
  const pins = usePinnedContent();
  const available = () => pins.campaignId !== null;
  return {
    available,
    isPinned: (assetId: string) => pins.isPinned(assetId),
    pin: (assetId: string) => pins.pin({ assetId, assetType }),
    /** The menu entry (none outside campaigns), to put after "Ansehen". */
    menuItems: (content: { assetId: string }): DropdownItem[] =>
      available()
        ? [
            {
              label: pins.isPinned(content.assetId) ? t("common.pinned.showPinnedShort") : t("common.pinned.pinShort"),
              icon: "ui-herausloesen",
              track: "pinned.menu.pin",
              action: () => pins.pin({ assetId: content.assetId, assetType }),
            },
          ]
        : [],
  };
}
