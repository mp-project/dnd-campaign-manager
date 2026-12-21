<script setup lang="ts">
/**
 * A campaign's picture (dashboard card, overview banner): its display variant from a signed link
 * the caller loaded (`myCampaignPicturesQuery`, `campaignPictureQuery`), else the wing seal on a
 * ground whose colour comes from the campaign's id, so campaigns without a picture still differ.
 * Fills its box; the box gives size and corners.
 */
import { computed, ref, watch } from "vue";

import WingSeal from "@/components/layout/WingSeal.vue";

import type { MediaLink } from "../api";

const props = withDefaults(defineProps<{ campaignId: string; link?: MediaLink | null; sealSize?: number }>(), {
  link: null,
  sealSize: 44,
});
const emit = defineEmits<{ failed: [] }>();

/** Grounds of the seal, one per campaign by its id. */
const GROUNDS = ["bg-navy-900", "bg-primary", "bg-avatar-teal", "bg-avatar-blue", "bg-avatar-brown", "bg-avatar-violet"] as const;

const ground = computed(() => {
  let hash = 0;
  for (const char of props.campaignId) hash = (hash * 31 + char.charCodeAt(0)) >>> 0;
  return GROUNDS[hash % GROUNDS.length];
});
/** A link that failed (expired meanwhile) shows the seal until a fresh one comes. */
const broken = ref(false);
watch(
  () => props.link?.url,
  () => {
    broken.value = false;
  },
);

function onError(): void {
  broken.value = true;
  emit("failed");
}
</script>

<template>
  <div
    class="relative flex h-full w-full items-center justify-center overflow-hidden"
    :class="ground"
    aria-hidden="true"
  >
    <img
      v-if="link && !broken"
      :src="link.url"
      alt=""
      class="absolute inset-0 h-full w-full object-cover"
      loading="lazy"
      decoding="async"
      @error="onError"
    >
    <WingSeal
      v-else
      :size="sealSize"
      tone="navy"
    />
  </div>
</template>
