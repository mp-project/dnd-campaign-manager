<script setup lang="ts">
/**
 * A character's portrait: the cover of its asset as a round picture, else its initials. Decorative
 * next to the name unless `alt` names it (the sheet's head).
 */
import Avatar from "@/components/base/Avatar.vue";
import { initialsOf } from "@/core/ui/initials";
import MediaImage from "@/modules/media/components/MediaImage.vue";
import type { AssetCover } from "@/modules/media/api";


const props = withDefaults(
  defineProps<{
    campaignId: string;
    name: string;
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
  <Avatar
    v-else
    :initials="initialsOf(name)"
    tone="burgundy"
    :size="size"
    class="shrink-0"
  />
</template>
