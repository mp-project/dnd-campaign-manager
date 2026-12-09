<script setup lang="ts">
/**
 * A quest's picture: its cover in a rounded frame, else the quest sign. Decorative next to the name,
 * unless `alt` names it (the dialog).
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
  { size: 40, variant: "thumbnail", alt: "" },
);
</script>

<template>
  <MediaImage
    v-if="props.cover"
    :campaign-id="campaignId"
    :media-id="props.cover.mediaId"
    :alt="alt"
    :variant="variant"
    class="shrink-0 rounded-control border border-gold/60 object-cover"
    :style="{ width: `${size}px`, height: `${size}px` }"
  />
  <Icon
    v-else
    name="nav-quests"
    :size="size >= 40 ? 40 : 32"
    class="shrink-0 text-earth"
    :style="{ width: `${size}px`, height: `${size}px` }"
    aria-hidden="true"
  />
</template>
