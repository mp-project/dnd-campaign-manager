<script setup lang="ts">
/**
 * In the top bar while the tab shows the campaign through a player's eyes: whose view it is, the
 * other players to switch to, every player at once, and the way back to the own view. Nothing in
 * the presentation of the board, which stays clean for a second screen.
 */
import { computed } from "vue";
import { useRoute } from "vue-router";

import DropdownMenu, { type DropdownItem } from "@/components/base/DropdownMenu.vue";
import Icon from "@/components/base/Icon.vue";
import { useCurrentCampaign } from "@/core/campaign/campaign";
import { useCampaignQuery } from "@/core/campaign/campaignQuery";
import { EVERY_PLAYER, useViewAs } from "@/core/campaign/viewAs";
import { useAppI18n } from "@/core/i18n";

import { membersQuery } from "../queries";
import { useViewAsActions } from "../viewAs";

const { t } = useAppI18n();
const route = useRoute();
const { campaign, campaignId } = useCurrentCampaign();
const { player } = useViewAs(campaignId);
const actions = useViewAsActions();
const members = useCampaignQuery(campaignId, membersQuery, () => !!player.value);
const players = computed(() => (members.data.value?.data ?? []).filter((member) => member.role === "PLAYER" && !member.isOwner));
const name = computed(() => players.value.find((member) => member.userId === player.value)?.displayName ?? t("campaign-memberships.viewAs.somePlayer"));
const label = computed(() =>
  player.value === EVERY_PLAYER ? t("campaign-memberships.viewAs.labelEvery") : t("campaign-memberships.viewAs.label", { name: name.value }),
);
const items = computed<DropdownItem[]>(() => {
  const id = campaignId.value;
  if (!id) return [];
  return [
    { heading: t("campaign-memberships.viewAs.switch") },
    ...players.value.map((member) => ({
      label: member.displayName,
      icon: "nav-gruppe" as const,
      active: member.userId === player.value,
      track: "view-as.switch",
      action: () => void actions.change(id, member.userId),
    })),
    {
      label: t("campaign-memberships.viewAs.everyPlayer"),
      icon: "nav-spielbrett" as const,
      active: player.value === EVERY_PLAYER,
      track: "view-as.switch",
      action: () => void actions.change(id, EVERY_PLAYER),
    },
    { divider: true },
    {
      label: t("campaign-memberships.viewAs.leave"),
      icon: "aktion-zurueck" as const,
      track: "view-as.leave",
      action: () => campaign.value && void actions.leave(campaign.value),
    },
  ];
});
</script>

<template>
  <DropdownMenu
    v-if="player && campaign && !route.meta.presentation"
    :items="items"
    :label="label"
  >
    <template #trigger="{ open, toggle }">
      <button
        type="button"
        class="shell-chip border-gold! max-md:w-10 max-md:justify-center max-md:px-0!"
        :aria-expanded="open"
        :aria-label="label"
        :title="label"
        data-track="view-as.menu"
        @click="toggle"
      >
        <Icon
          name="ui-eye"
          :size="18"
        />
        <span class="max-w-40 truncate max-md:hidden">{{ label }}</span>
      </button>
    </template>
  </DropdownMenu>
</template>
