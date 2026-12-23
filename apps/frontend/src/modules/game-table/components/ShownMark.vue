<script setup lang="ts">
/** The eye on whatever the players' board shows right now, at its top right corner (the parent is positioned). */
import Icon from "@/components/base/Icon.vue";
import { useAppI18n } from "@/core/i18n";

const { t } = useAppI18n();
</script>

<template>
  <span
    class="pointer-events-none absolute -top-1.5 -right-1.5 z-1 flex size-5.5 items-center justify-center rounded-full bg-gold text-navy-950 shadow-soft ring-2 ring-parchment-card"
    :title="t('game-table.board.onBoard')"
  >
    <Icon
      name="ui-eye"
      :size="14"
    />
    <span class="sr-only">{{ t("game-table.board.onBoard") }}</span>
  </span>
</template>
