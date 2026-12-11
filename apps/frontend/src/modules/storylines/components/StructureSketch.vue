<script setup lang="ts">
/**
 * A small picture of what a storyline's structure means: linear as one line of scenes from the
 * start to the end, branching as a story that splits, meets again on one scene and reaches
 * several ends. Shown below
 * the structure's choice in the editor, with a short text beside it.
 */
import { computed } from "vue";

import { useAppI18n } from "@/core/i18n";

import type { StorylineStructure } from "../api";

const props = defineProps<{ structure: StorylineStructure }>();

const { t } = useAppI18n();

type Point = readonly [number, number];
/** A way between two scenes, bending smoothly where it changes height. */
const way = ([x1, y1]: Point, [x2, y2]: Point) => {
  const middle = (x1 + x2) / 2;
  return `M${x1} ${y1} C${middle} ${y1} ${middle} ${y2} ${x2} ${y2}`;
};

const LINEAR = {
  start: [24, 60] as Point,
  scenes: [[90, 60], [156, 60], [222, 60]] as Point[],
  ends: [[292, 60]] as Point[],
  ways: [
    [[24, 60], [90, 60]],
    [[90, 60], [156, 60]],
    [[156, 60], [222, 60]],
    [[222, 60], [292, 60]],
  ] as [Point, Point][],
};

const BRANCHING = {
  start: [24, 60] as Point,
  scenes: [[86, 60], [156, 30], [156, 92], [226, 14], [226, 60], [226, 100]] as Point[],
  ends: [[292, 14], [292, 60], [292, 100]] as Point[],
  ways: [
    [[24, 60], [86, 60]],
    // The story splits …
    [[86, 60], [156, 30]],
    [[86, 60], [156, 92]],
    [[156, 30], [226, 14]],
    [[156, 92], [226, 100]],
    // … and two of its paths meet again.
    [[156, 30], [226, 60]],
    [[156, 92], [226, 60]],
    [[226, 14], [292, 14]],
    [[226, 60], [292, 60]],
    [[226, 100], [292, 100]],
  ] as [Point, Point][],
};

const sketch = computed(() => (props.structure === "LINEAR" ? LINEAR : BRANCHING));
// i18n-dynamic: storylines.editor.structureSketch.*
const title = computed(() => t(`storylines.structures.${props.structure}`));
const hint = computed(() => t(`storylines.editor.structureSketch.${props.structure}`));
</script>

<template>
  <figure class="card-sunk flex flex-col gap-3 p-4">
    <svg
      viewBox="0 0 316 112"
      class="h-auto w-full max-w-[22rem]"
      role="img"
      :aria-label="t('storylines.editor.structureSketch.label', { structure: title })"
    >
      <path
        v-for="([from, to], index) in sketch.ways"
        :key="`way-${index}`"
        :d="way(from, to)"
        class="fill-none stroke-line-strong"
        stroke-width="2.5"
        stroke-linecap="round"
      />
      <circle
        :cx="sketch.start[0]"
        :cy="sketch.start[1]"
        r="9"
        class="fill-primary"
      />
      <circle
        v-for="([x, y], index) in sketch.scenes"
        :key="`scene-${index}`"
        :cx="x"
        :cy="y"
        r="7"
        class="fill-parchment-card stroke-earth"
        stroke-width="2.5"
      />
      <rect
        v-for="([x, y], index) in sketch.ends"
        :key="`end-${index}`"
        :x="x - 8"
        :y="y - 8"
        width="16"
        height="16"
        rx="3"
        class="fill-gold stroke-earth"
        stroke-width="2"
      />
    </svg>
    <figcaption class="flex min-w-0 flex-col gap-1">
      <span class="font-semibold text-ink">{{ title }}</span>
      <span class="text-[0.9375rem] leading-snug text-ink-2">{{ hint }}</span>
      <span class="meta">{{ t("storylines.editor.structureSketch.legend") }}</span>
    </figcaption>
  </figure>
</template>
