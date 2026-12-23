<script setup lang="ts">
/**
 * In the head of a picture shown whole at the game table: shows it by itself on the players' board,
 * or takes it off again. It is shown only while it lies there and shares nothing.
 */
import { computed } from "vue";

import BaseButton from "@/components/base/BaseButton.vue";
import IconButton from "@/components/base/IconButton.vue";
import { useCampaignQuery } from "@/core/campaign/campaignQuery";
import { useAppI18n } from "@/core/i18n";
import { useCan } from "@/core/permissions/useCan";

import { useGameTableActions } from "../actions";
import { showPictureOnBoard } from "../api";
import { gameTableQuery } from "../queries";

const props = defineProps<{
  campaignId: string;
  mediaId: string;
  /** As a button with its text: "Nur Bild zeigen" beside showing content with its text. */
  labelled?: boolean;
  /** It is the cover of content shown in a window: "only the picture" beside showing it with its text. */
  cover?: boolean;
}>();

const { t } = useAppI18n();
const { can } = useCan();
const actions = useGameTableActions(() => props.campaignId);
const table = useCampaignQuery(() => props.campaignId, (id) => gameTableQuery(id), () => can("gameTable.run"));
const shown = computed(() => table.data.value?.board?.mediaId === props.mediaId);
const label = computed(() =>
  shown.value
    ? props.labelled
      ? t("game-table.board.takeOff")
      : t("game-table.board.pictureHide")
    : props.labelled
      ? t("game-table.board.pictureOnly")
      : props.cover
        ? t("game-table.board.coverOnly")
        : t("game-table.board.pictureShow"),
);

function toggle(): void {
  void actions.run((id) => showPictureOnBoard(id, shown.value ? null : props.mediaId));
}
</script>

<template>
  <BaseButton
    v-if="labelled && can('gameTable.run') && table.data.value?.session"
    size="sm"
    icon="ui-image"
    :variant="shown ? 'primary' : 'secondary'"
    :title="shown ? t('game-table.board.pictureHide') : t('game-table.board.coverOnly')"
    :aria-pressed="shown"
    :loading="actions.busy.value"
    data-track="game-table.board.picture"
    @click="toggle"
  >
    {{ label }}
  </BaseButton>
  <IconButton
    v-else-if="can('gameTable.run') && table.data.value?.session"
    :icon="cover ? 'ui-image' : 'nav-spielbrett'"
    :label="label"
    :aria-pressed="shown"
    :class="shown && 'bg-primary-soft text-brand'"
    :loading="actions.busy.value"
    data-track="game-table.board.picture"
    @click="toggle"
  />
</template>
