<script setup lang="ts">
/**
 * The grid of a battle map as an SVG layer over its picture (placed `absolute inset-0` over a frame
 * of the picture's shape), independent of any renderer: `cellsAcross` cells span the width, as many
 * down as the shape gives, shifted by the offsets (fractions of a cell). With `sample` (the planner)
 * one cell with a figure and a scale of two cells show how large a cell is.
 */
import { computed, useId } from "vue";

import type { Battlemap } from "../api";

const props = defineProps<{
  battlemap: Pick<Battlemap, "cellsAcross" | "offsetX" | "offsetY" | "color" | "opacity">;
  /** The picture's width / height. */
  ratio: number;
  /** Text of the scale (two cells, "3 m"); shows the sample cell and scale when set. */
  sample?: string;
}>();

const patternId = useId();
const width = computed(() => props.battlemap.cellsAcross);
const height = computed(() => props.battlemap.cellsAcross / props.ratio);
/** The sample cell: the second whole cell from the top left. */
const cell = computed(() => ({ x: props.battlemap.offsetX + 1, y: props.battlemap.offsetY + 1 }));
const tone = computed(() => (props.battlemap.color === "DARK" ? "grid-dark" : "grid-light"));
</script>

<template>
  <svg
    class="pointer-events-none absolute inset-0 size-full"
    :viewBox="`0 0 ${width} ${height}`"
    preserveAspectRatio="none"
    aria-hidden="true"
  >
    <defs>
      <pattern
        :id="patternId"
        :x="battlemap.offsetX"
        :y="battlemap.offsetY"
        width="1"
        height="1"
        patternUnits="userSpaceOnUse"
      >
        <path
          d="M 1 0 L 0 0 0 1"
          fill="none"
          :class="tone"
          stroke-width="1"
          vector-effect="non-scaling-stroke"
        />
      </pattern>
    </defs>
    <rect
      width="100%"
      height="100%"
      :fill="`url(#${patternId})`"
      :opacity="battlemap.opacity / 100"
    />
    <g v-if="sample">
      <rect
        :x="cell.x"
        :y="cell.y"
        width="1"
        height="1"
        class="sample-cell"
        stroke-width="2"
        vector-effect="non-scaling-stroke"
      />
      <circle
        :cx="cell.x + 0.5"
        :cy="cell.y + 0.5"
        r="0.38"
        class="sample-figure"
        stroke-width="2"
        vector-effect="non-scaling-stroke"
      />
      <g :transform="`translate(${cell.x} ${cell.y + 1.45})`">
        <rect
          x="-0.15"
          y="-0.32"
          width="2.3"
          height="0.95"
          rx="0.12"
          class="sample-plate"
        />
        <path
          d="M0 0H2M0 -0.14V0.14M1 -0.09V0.09M2 -0.14V0.14"
          class="sample-scale"
          stroke-width="2"
          fill="none"
          vector-effect="non-scaling-stroke"
        />
        <text
          x="1"
          y="0.5"
          text-anchor="middle"
          font-size="0.36"
          class="sample-text"
        >{{ sample }}</text>
      </g>
    </g>
  </svg>
</template>

<style scoped>
.grid-light { stroke: var(--color-parchment); }
.grid-dark { stroke: var(--color-ink); }
.sample-cell {
  fill: color-mix(in srgb, var(--color-gold-light) 30%, transparent);
  stroke: var(--color-gold-light);
}
.sample-figure {
  fill: var(--color-info);
  stroke: var(--color-parchment);
}
.sample-plate { fill: color-mix(in srgb, var(--color-navy-950) 85%, transparent); }
.sample-scale { stroke: var(--color-gold-light); }
.sample-text { fill: var(--color-parchment); }
</style>
