<script setup lang="ts">
/** A combat value on a shape of its own: shield, bolt, arrow, seal, eye or heart, the number large, its unit small. */
import { computed } from "vue";

export type EmblemShape = "shield" | "bolt" | "arrow" | "seal" | "eye" | "heart";

const props = defineProps<{ shape: EmblemShape; value: string }>();

const SHAPES: Record<EmblemShape, { path: string; mark?: string }> = {
  shield: { path: "M50 3 92 14v32c0 26-19 42-42 51C27 88 8 72 8 46V14Z" },
  bolt: { path: "M50 2 96 50 50 98 4 50Z", mark: "M56 16 34 54h14l-6 30 24-40H52Z" },
  arrow: { path: "M4 18h64l28 32-28 32H4l16-32Z", mark: "M36 30l18 20-18 20M54 30l18 20-18 20" },
  seal: {
    path: "M50 3l11 8 14-2 5 13 13 5-2 14 8 11-8 11 2 14-13 5-5 13-14-2-11 8-11-8-14 2-5-13-13-5 2-14-8-11 8-11-2-14 13-5 5-13 14 2Z",
    mark: "M16 52a34 34 0 1 0 68 0 34 34 0 1 0-68 0",
  },
  eye: { path: "M2 50C20 20 80 20 98 50 80 80 20 80 2 50Z", mark: "M28 50a22 22 0 1 0 44 0 22 22 0 1 0-44 0" },
  heart: { path: "M50 94C14 68 3 46 11 27 20 8 43 10 50 28 57 10 80 8 89 27 97 46 86 68 50 94Z" },
};
const parts = computed(() => {
  const [number = "", ...unit] = props.value.split(/\s+/);
  return { number, unit: unit.join(" ") };
});
</script>

<template>
  <span class="relative flex h-18 w-20 flex-col items-center justify-center text-parchment-card">
    <svg
      viewBox="0 0 100 100"
      preserveAspectRatio="none"
      class="emblem absolute inset-0 size-full"
      :class="shape === 'shield' || shape === 'heart' ? 'fill-primary' : 'fill-navy-900'"
      aria-hidden="true"
    >
      <path
        :d="SHAPES[shape].path"
        stroke="var(--color-gold)"
        stroke-width="3"
        stroke-linejoin="round"
        vector-effect="non-scaling-stroke"
      />
      <path
        v-if="SHAPES[shape].mark"
        :d="SHAPES[shape].mark"
        fill="none"
        stroke="var(--color-gold)"
        stroke-opacity="0.4"
        stroke-width="1.5"
        stroke-linejoin="round"
        vector-effect="non-scaling-stroke"
      />
    </svg>
    <span class="relative font-display text-[1.5rem] leading-none font-semibold">{{ parts.number }}</span>
    <span
      v-if="parts.unit"
      class="relative text-[0.75rem] leading-none"
    >{{ parts.unit }}</span>
  </span>
</template>

<style scoped>
.emblem {
  filter: drop-shadow(0 2px 3px color-mix(in srgb, var(--color-navy-950) 25%, transparent));
}
</style>
