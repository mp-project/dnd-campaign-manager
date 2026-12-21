<script setup lang="ts">
/** A discovery lying slightly tilted at the edge of the board; opens for the viewer alone. */
import type { IconName } from "@/components/base/iconNames";
import type { AssetCover } from "@/modules/media/api";
import ContentPicture from "@/modules/media/components/ContentPicture.vue";

defineProps<{ campaignId: string; title: string; kind: string; icon: IconName; cover: AssetCover | null; tilt: number; active?: boolean }>();
defineEmits<{ open: [] }>();
</script>

<template>
  <button
    type="button"
    class="board-card grid w-full gap-1 rounded-control border bg-parchment-card p-2.5 text-left shadow-soft"
    :class="active ? 'border-gold ring-2 ring-gold/70' : 'border-gold/50'"
    :style="{ '--tilt': `${tilt}deg` }"
    @click="$emit('open')"
  >
    <ContentPicture
      :campaign-id="campaignId"
      :cover="cover"
      :icon="icon"
      :icon-size="48"
      class="aspect-square w-full"
    />
    <span class="mt-1 truncate font-heading text-[1.0625rem] font-bold text-heading">{{ title }}</span>
    <span class="meta truncate">{{ kind }}</span>
  </button>
</template>

<style scoped>
.board-card {
  transform: rotate(var(--tilt));
}

.board-card:hover,
.board-card:focus-visible {
  transform: translateY(-2px);
}

@media (prefers-reduced-motion: no-preference) {
  .board-card {
    transition: transform 0.2s;
  }
}
</style>
