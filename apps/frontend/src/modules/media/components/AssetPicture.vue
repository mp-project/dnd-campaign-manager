<script setup lang="ts">
/**
 * The picture of one content that asks for its cover itself: small in the head of an editor, with
 * `large` in an overview (a click opens the whole picture), there nothing without a picture; `light`
 * loads only the thumbnail for it (phones).
 */
import { useQuery } from "@tanstack/vue-query";
import { computed } from "vue";

import type { IconName } from "@/components/base/iconNames";

import { assetCoversQuery } from "../queries";
import ContentPicture from "./ContentPicture.vue";

const props = defineProps<{ campaignId: string; assetId: string; icon?: IconName; large?: boolean; light?: boolean }>();
const covers = useQuery(computed(() => assetCoversQuery(props.campaignId, [props.assetId])));
const cover = computed(() => covers.data.value?.get(props.assetId));
</script>

<template>
  <ContentPicture
    v-if="!large || cover"
    :campaign-id="campaignId"
    :cover="cover"
    :icon="icon"
    :icon-size="32"
    :variant="large && !light ? 'display' : 'thumbnail'"
    :alt="large ? (cover?.altText ?? '') : ''"
    :zoomable="large"
    :class="large ? 'size-40' : 'size-11 md:size-20'"
  />
</template>
