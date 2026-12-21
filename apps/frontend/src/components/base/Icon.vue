<script setup lang="ts">
/**
 * Icon from the shared sprite (public/assets/icons/questaria.svg), colored through currentColor
 * (text-ink, text-gold-light …). Sizes 16/20/24/32, domain icons in page headers 40–48,
 * in px at the normal text size; drawn in rem, so they grow with the text.
 * Without `label` it is decorative (hidden from screen readers). An unknown name renders nothing.
 */
import { computed } from "vue";

import type { IconName } from "./iconNames";

const props = withDefaults(defineProps<{ name: IconName; size?: number | string; label?: string }>(), {
  size: 20,
  label: "",
});

const href = computed(() => `${import.meta.env.BASE_URL}assets/icons/questaria.svg#${props.name}`);
const length = computed(() => `${Number(props.size) / 16}rem`);
</script>

<template>
  <svg
    :width="length"
    :height="length"
    viewBox="0 0 24 24"
    class="shrink-0"
    :role="label ? 'img' : undefined"
    :aria-label="label || undefined"
    :aria-hidden="label ? undefined : 'true'"
    focusable="false"
  ><use :href="href" /></svg>
</template>
