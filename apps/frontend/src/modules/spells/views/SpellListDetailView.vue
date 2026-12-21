<script setup lang="ts">
/**
 * `…/zauber/listen/:list`: the spell list window beside the lists tab. Closing goes back to the tab
 * with its filters; a spell of the list opens in the spell dialog of the spells tab.
 */
import { parseRefSegment, toRefSegment } from "@dnd/contracts";
import { computed } from "vue";
import { useRoute, useRouter } from "vue-router";

import { useCurrentCampaign } from "@/core/campaign/campaign";
import { useCan } from "@/core/permissions/useCan";

import type { SpellListItem } from "../api";
import SpellListDialog from "../components/SpellListDialog.vue";

const route = useRoute();
const router = useRouter();
const { campaign, campaignId } = useCurrentCampaign();
const { can } = useCan();
const player = computed(() => route.meta.area === "player");
/** Game master and editors open the editor from here, unless the campaign is read-only. */
const editTo = computed(() =>
  !player.value && can("spells.update") && !campaign.value?.readOnly
    ? { name: "campaign-spell-lists-edit", params: { campaign: route.params.campaign, list: route.params.list }, query: route.query }
    : undefined,
);
const spellListId = computed(() => (typeof route.params.list === "string" ? parseRefSegment(route.params.list)?.id : undefined));
const spellTo = (spell: SpellListItem) => ({
  name: player.value ? "player-spells-spell" : "campaign-spells-spell",
  params: { campaign: route.params.campaign, spell: toRefSegment(spell.id) },
});

const open = computed({
  get: () => true,
  set: (value) => {
    if (!value) void router.push({ name: player.value ? "player-spell-lists" : "campaign-spell-lists", params: { campaign: route.params.campaign }, query: route.query });
  },
});
</script>

<template>
  <SpellListDialog
    v-if="campaignId && spellListId"
    v-model="open"
    :campaign-id="campaignId"
    :spell-list-id="spellListId"
    :spell-to="spellTo"
    :edit-to="editTo"
  />
</template>
