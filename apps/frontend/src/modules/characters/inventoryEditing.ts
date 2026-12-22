import { useQueryClient } from "@tanstack/vue-query";
import { computed, type Ref, ref } from "vue";

import { campaignKey } from "@/core/api/queryClient";
import { useCurrentCampaign } from "@/core/campaign/campaign";
import { useCampaignQuery } from "@/core/campaign/campaignQuery";
import { useCan } from "@/core/permissions/useCan";
import { settingsQuery } from "@/modules/campaign-settings/queries";

import { addInventoryItem, changeInventoryItem, type FullCharacter, type InventoryCommand, type InventoryEntry } from "./api";

/**
 * Changes of a character's inventory. Every answer is the whole character (its sheet computed anew
 * with what it now holds), which replaces the cached sheet; giving an item also reloads the other
 * characters. One change runs at a time per sheet (`busy`).
 */
export function useCharacterInventory(campaignId: Ref<string | null>, character: Ref<FullCharacter | null>) {
  const queryClient = useQueryClient();
  const busy = ref(false);
  const { role, isAdministrator } = useCan();
  const settings = useCampaignQuery(campaignId, settingsQuery);
  const { campaign } = useCurrentCampaign();

  const runsAll = computed(() => role.value !== "PLAYER" || isAdministrator.value);
  /** Game master, editors and administrators always; the player their own while the campaign allows it. */
  const canChange = computed(() => {
    const current = character.value;
    if (!current || current.status === "ARCHIVED" || campaign.value?.readOnly) return false;
    return runsAll.value || (settings.data.value?.playerRights.manageInventory ?? false);
  });
  /** Only the game master lets a player know what an item is. */
  const canIdentify = computed(() => canChange.value && runsAll.value);

  async function run(work: (id: string, current: FullCharacter) => Promise<FullCharacter>, othersToo = false) {
    const current = character.value;
    const id = campaignId.value;
    if (!current || !id) return;
    busy.value = true;
    try {
      const answer = await work(id, current);
      queryClient.setQueryData(campaignKey(id, "characters", "detail", current.id), answer);
      if (othersToo) await queryClient.invalidateQueries({ queryKey: campaignKey(id, "characters") });
    } finally {
      busy.value = false;
    }
  }

  const add = (itemAssetId: string, quantity: number, baseItemAssetId: string | null = null) =>
    run(async (id, current) => (await addInventoryItem(id, current.id, { itemAssetId, quantity, baseItemAssetId })) as FullCharacter);

  const change = (entry: InventoryEntry, command: InventoryCommand) =>
    run(async (id, current) => (await changeInventoryItem(id, current.id, entry.id, command)) as FullCharacter, command.action === "GIVE");

  return { add, change, busy, canChange, canIdentify };
}

/** The pieces' weight of one row, in pounds as stored (null: the item names none). */
export const rowWeight = (entry: InventoryEntry) => (entry.weight === null ? null : Math.round(entry.weight * entry.quantity * 100) / 100);
