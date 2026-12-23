<script setup lang="ts">
/** What the players' board shows right now (content by name, a picture by itself), with the way to take it off; nothing while it is empty. */
import BaseButton from "@/components/base/BaseButton.vue";
import Icon from "@/components/base/Icon.vue";
import { useAppI18n } from "@/core/i18n";

import type { GameTableActions } from "../actions";
import { type GameTable, showOnBoard } from "../api";

defineProps<{ board: GameTable["board"]; actions: GameTableActions }>();
const { t } = useAppI18n();
</script>

<template>
  <div
    v-if="board"
    class="mb-4 flex flex-wrap items-center gap-x-3 gap-y-2 rounded-control border border-gold bg-parchment-card px-3 py-2"
  >
    <Icon
      name="nav-spielbrett"
      :size="20"
      class="shrink-0 text-brand"
    />
    <p class="min-w-0 flex-1">
      {{ board.name ? t("game-table.board.now", { name: board.name }) : t("game-table.board.nowPicture") }}
    </p>
    <BaseButton
      size="sm"
      :disabled="actions.busy.value"
      @click="actions.run((id) => showOnBoard(id, null))"
    >
      {{ t("game-table.board.hide") }}
    </BaseButton>
  </div>
</template>
