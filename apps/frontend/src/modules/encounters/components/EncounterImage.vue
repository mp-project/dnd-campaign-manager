<script setup lang="ts">
/**
 * An encounter's picture: its cover in a square frame, else the sign of its kind. Decorative next to
 * the name, unless `alt` names it (the dialog).
 */
import { computed } from "vue";

import ContentPicture from "@/modules/media/components/ContentPicture.vue";
import type { AssetCover } from "@/modules/media/api";

import type { EncounterType } from "../api";
import { ENCOUNTER_TYPE_LOOK } from "../model";

const props = withDefaults(
  defineProps<{
    campaignId: string;
    cover: AssetCover | null | undefined;
    type: EncounterType;
    /** Side in pixels, the same with and without a picture. */
    size?: number;
    variant?: "thumbnail" | "display";
    alt?: string;
    zoomable?: boolean;
  }>(),
  { size: 40, variant: "thumbnail", alt: "" },
);
const icon = computed(() => ENCOUNTER_TYPE_LOOK[props.type].icon);
</script>

<template>
  <ContentPicture
    :campaign-id="campaignId"
    :cover="cover"
    :size="size"
    :variant="variant"
    :alt="alt"
    :zoomable="zoomable"
    :icon="icon"
    :icon-size="size >= 64 ? 48 : size >= 40 ? 24 : 18"
  />
</template>
