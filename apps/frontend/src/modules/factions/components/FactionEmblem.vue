<script setup lang="ts">
/**
 * A faction's emblem: its cover in a square frame, else the faction sign. The picture
 * is decorative next to the name, unless `alt` names it (the dialog).
 */
import ContentPicture from "@/modules/media/components/ContentPicture.vue";
import type { AssetCover } from "@/modules/media/api";

withDefaults(
  defineProps<{
    campaignId: string;
    cover: AssetCover | null | undefined;
    /** Side in pixels, the same with and without a picture. */
    size?: number;
    variant?: "thumbnail" | "display";
    alt?: string;
    zoomable?: boolean;
  }>(),
  { size: 44, variant: "thumbnail", alt: "" },
);
</script>

<template>
  <ContentPicture
    :campaign-id="campaignId"
    :cover="cover"
    :size="size"
    :variant="variant"
    :alt="alt"
    :zoomable="zoomable"
    icon="orig-fraktion"
    :icon-size="size >= 64 ? 48 : size >= 40 ? 24 : 18"
  />
</template>
