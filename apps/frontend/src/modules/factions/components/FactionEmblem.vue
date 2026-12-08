<script setup lang="ts">
/**
 * A faction's emblem: its cover as a round picture, else the faction sign on parchment. The picture
 * is decorative next to the name, unless `alt` names it (the dialog).
 */
import Icon from "@/components/base/Icon.vue";
import MediaImage from "@/modules/media/components/MediaImage.vue";
import type { AssetCover } from "@/modules/media/api";

const props = withDefaults(
  defineProps<{
    campaignId: string;
    cover: AssetCover | null | undefined;
    /** Side in pixels, the same with and without a picture. */
    size?: number;
    variant?: "thumbnail" | "display";
    alt?: string;
  }>(),
  { size: 44, variant: "thumbnail", alt: "" },
);
</script>

<template>
  <MediaImage
    v-if="props.cover"
    :campaign-id="campaignId"
    :media-id="props.cover.mediaId"
    :alt="alt"
    :variant="variant"
    class="shrink-0 rounded-full border border-gold/60"
    :style="{ width: `${size}px`, height: `${size}px` }"
  />
  <span
    v-else
    class="flex shrink-0 items-center justify-center rounded-full border border-gold/60 bg-parchment-sunk text-brand"
    :style="{ width: `${size}px`, height: `${size}px` }"
    aria-hidden="true"
  >
    <Icon
      name="orig-fraktion"
      :size="size >= 64 ? 32 : 24"
    />
  </span>
</template>
