<script setup lang="ts">
/**
 * The overview of a `PanZoomCanvas` in its overlay: the world small (a picture in the slot, dots for
 * the points) with a frame around what is on screen; a click there centres the view on that spot.
 */
import { computed } from "vue";

import { useAppI18n } from "@/core/i18n";

/** What the overview needs of the surface (its exposed state). */
type MiniMapTarget = {
  view: { x: number; y: number; k: number };
  size: { width: number; height: number };
  centerOn(point: { x: number; y: number }): void;
};

const props = withDefaults(
  defineProps<{
    target: MiniMapTarget | null;
    worldWidth: number;
    worldHeight: number;
    /** Points as shares of the world (0..1). */
    points?: readonly { x: number; y: number }[];
    width?: number;
  }>(),
  { points: () => [], width: 112 },
);

const { t } = useAppI18n();
const height = computed(() => Math.round((props.width * props.worldHeight) / props.worldWidth));

/** What is on screen, as a frame in the overview. */
const frame = computed(() => {
  const target = props.target;
  if (!target?.size.width) return null;
  const { view, size } = target;
  const x = Math.max(0, -view.x / view.k);
  const y = Math.max(0, -view.y / view.k);
  const w = Math.min(props.worldWidth - x, size.width / view.k);
  const h = Math.min(props.worldHeight - y, size.height / view.k);
  const scale = props.width / props.worldWidth;
  return { left: `${x * scale}px`, top: `${y * scale}px`, width: `${Math.max(4, w * scale)}px`, height: `${Math.max(4, h * scale)}px` };
});

function center(event: MouseEvent): void {
  const box = (event.currentTarget as HTMLElement).getBoundingClientRect();
  props.target?.centerOn({ x: (event.clientX - box.left) / box.width, y: (event.clientY - box.top) / box.height });
}
</script>

<template>
  <div
    class="rounded-control border border-line bg-parchment-card p-2 shadow-soft"
    data-no-pan
  >
    <button
      type="button"
      class="relative block overflow-hidden rounded-sm border border-primary/70 bg-primary-soft"
      :style="{ width: `${width}px`, height: `${height}px` }"
      :aria-label="t('common.canvas.overview')"
      @click="center"
    >
      <span class="absolute inset-0 opacity-50"><slot /></span>
      <span
        v-for="(point, index) in points"
        :key="index"
        class="absolute size-1.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-brand"
        :style="{ left: `${point.x * 100}%`, top: `${point.y * 100}%` }"
      />
      <span
        v-if="frame"
        class="absolute border-2 border-brand/80"
        :style="frame"
      />
    </button>
  </div>
</template>
