<script setup lang="ts">
/**
 * In the head of a picture shown whole at the game table: shows it by itself on the players' board,
 * or takes it off again. It is shown only while it lies there and shares nothing.
 */
import { computed } from "vue";

import IconButton from "@/components/base/IconButton.vue";
import { useCampaignQuery } from "@/core/campaign/campaignQuery";
import { useAppI18n } from "@/core/i18n";
import { useCan } from "@/core/permissions/useCan";

import { useGameTableActions } from "../actions";
import { showPictureOnBoard } from "../api";
import { gameTableQuery } from "../queries";

const props = defineProps<{ campaignId: string; mediaId: string }>();

const { t } = useAppI18n();
const { can } = useCan();
const actions = useGameTableActions(() => props.campaignId);
const table = useCampaignQuery(() => props.campaignId, (id) => gameTableQuery(id), () => can("gameTable.run"));
const shown = computed(() => table.data.value?.board?.mediaId === props.mediaId);
const label = computed(() => (shown.value ? t("game-table.board.pictureHide") : t("game-table.board.pictureShow")));

function toggle(): void {
  void actions.run((id) => showPictureOnBoard(id, shown.value ? null : props.mediaId));
}
</script>

<template>
  <IconButton
    v-if="can('gameTable.run') && table.data.value?.session"
    icon="nav-spielbrett"
    :label="label"
    :aria-pressed="shown"
    :class="shown && 'bg-primary-soft text-brand'"
    :loading="actions.busy.value"
    data-track="game-table.board.picture"
    @click="toggle"
  />
</template>
