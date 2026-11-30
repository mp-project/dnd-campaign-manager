<script setup lang="ts">
/** The general search in the top bars: a magnifier that opens the palette (also ⌘K / Ctrl+K, "/"). */
import Icon from "@/components/base/Icon.vue";
import { useAppI18n } from "@/core/i18n";

import { useSearchStore } from "../store";

const { t } = useAppI18n();
const store = useSearchStore();
</script>

<template>
  <button
    type="button"
    class="flex size-11 items-center justify-center rounded-control text-parchment hover:bg-navy-800 focus-visible:outline-2 focus-visible:outline-gold-light"
    :aria-label="t('search.open')"
    :title="t('search.openShortcut')"
    @click="store.open = true"
  >
    <Icon
      name="aktion-suchen"
      :size="24"
    />
  </button>
</template>
