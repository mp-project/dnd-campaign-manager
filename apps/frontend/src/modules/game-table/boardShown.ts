import { computed } from "vue";

import { useCampaignQuery } from "@/core/campaign/campaignQuery";
import { useCan } from "@/core/permissions/useCan";

import { gameTableQuery } from "./queries";

/** Rule content: shown on the board with its text, it is readable for the players only while it lies there. */
export const RULE_ASSET_TYPES: ReadonlySet<string> = new Set([
  "FEATURE",
  "CLASS",
  "SUBCLASS",
  "SPECIES",
  "SPECIES_VARIANT",
  "FEAT",
  "SPELL",
  "SPELL_LIST",
  "ITEM",
  "BACKGROUND",
]);

/** What the players' board shows, for marking it where it stands at the table (game master and editors only). */
export function useShownOnBoard(campaignId: () => string) {
  const { can } = useCan();
  const table = useCampaignQuery(campaignId, (id) => gameTableQuery(id), () => can("gameTable.run"));
  const board = computed(() => (table.data.value?.session ? (table.data.value.board ?? null) : null));
  return {
    board,
    mediaId: computed(() => board.value?.mediaId ?? null),
    isShown: (assetId: string | null | undefined) => !!assetId && board.value?.assetId === assetId,
  };
}
