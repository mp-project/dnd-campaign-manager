<script setup lang="ts">
/**
 * A small chip in the table's head: what the players' board shows right now (content by name, a
 * picture by itself), with the way to take it off; nothing while it is empty. In the head it moves
 * nothing on the page.
 */
import IconButton from "@/components/base/IconButton.vue";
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
    class="flex max-w-72 min-w-0 items-center gap-1.5 rounded-full border border-gold/60 py-0.5 pr-0.5 pl-2.5 text-[0.8125rem] text-parchment"
    role="status"
  >
    <Icon
      name="nav-spielbrett"
      :size="16"
      class="shrink-0 text-gold-light"
    />
    <span class="min-w-0 truncate">{{ board.name ? t("game-table.board.chip", { name: board.name }) : t("game-table.board.chipPicture") }}</span>
    <IconButton
      icon="aktion-schliessen"
      size="sm"
      :icon-size="16"
      :label="t('game-table.board.hide')"
      class="size-7! shrink-0 text-parchment hover:bg-navy-800!"
      :loading="actions.busy.value"
      data-track="game-table.board.hideChip"
      @click="actions.run((id) => showOnBoard(id, null))"
    />
  </div>
</template>
