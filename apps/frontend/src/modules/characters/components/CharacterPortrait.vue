<script setup lang="ts">
/**
 * A character's portrait: the cover of its asset in a square frame, else its initials. Decorative
 * next to the name unless `alt` names it (the sheet's head).
 */
import Avatar from "@/components/base/Avatar.vue";
import { initialsOf } from "@/core/ui/initials";
import ContentPicture from "@/modules/media/components/ContentPicture.vue";
import type { AssetCover } from "@/modules/media/api";


withDefaults(
  defineProps<{
    campaignId: string;
    name: string;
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
  >
    <Avatar
      :initials="initialsOf(name)"
      tone="burgundy"
      :size="size"
      class="rounded-control!"
    />
  </ContentPicture>
</template>
