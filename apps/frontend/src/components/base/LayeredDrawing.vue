<script setup lang="ts">
/**
 * The paths of a layered drawing (`layeredDrawing.ts`) inside an `<svg>` whose `stroke="currentColor"`
 * colours the lines. Colours come from `--art-ink` (the tones, as the lines), `--art-ground` (what lies
 * behind) and `--art-accent`; without them those of the navigation. `v-stroke`, `v-fill` and `v-dashed`
 * mark the paths for transitions.
 */
import type { DrawingPath } from "./layeredDrawing";

defineProps<{ drawing: readonly DrawingPath[] }>();
</script>

<template>
  <path
    v-for="(path, index) in drawing"
    :key="index"
    :class="[`v-${path.kind}`, path.look]"
    :d="path.d"
    :pathLength="path.kind === 'stroke' ? 1 : undefined"
  />
</template>

<style scoped>
.v-fill {
  stroke: none;
}
.tone-0 {
  fill: var(--art-ground, var(--color-navy-950));
}
.tone-1 {
  fill: color-mix(in srgb, var(--art-ink, var(--color-mist)) 13%, var(--art-ground, var(--color-navy-950)));
}
.tone-2 {
  fill: color-mix(in srgb, var(--art-ink, var(--color-mist)) 28%, var(--art-ground, var(--color-navy-950)));
}
.tone-3 {
  fill: color-mix(in srgb, var(--art-ink, var(--color-mist)) 48%, var(--art-ground, var(--color-navy-950)));
}
.line-L {
  stroke-width: 1.5;
}
.line-D {
  stroke-width: 1.05;
}
.line-H {
  stroke-width: 0.7;
}
.v-dashed {
  stroke-width: 1.2;
  stroke-dasharray: 3 3;
}
.ink-C {
  fill: currentColor;
}
.ink-K {
  stroke: var(--art-ground, var(--color-navy-950));
  stroke-width: 0.9;
}
.ink-G {
  fill: var(--art-accent, var(--color-gold-light));
}
.ink-G2 {
  fill: color-mix(in srgb, var(--art-accent, var(--color-gold-light)) 45%, var(--color-parchment));
}
.ink-S,
.ink-S2 {
  stroke: var(--art-accent, var(--color-gold-light));
  stroke-width: 1;
}
.ink-S2 {
  stroke-width: 1.5;
}
</style>
