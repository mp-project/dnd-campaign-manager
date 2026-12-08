<script setup lang="ts">
/**
 * A numbered marker on a place's map (world coordinates in px): a round chip with its number and a
 * short tip on the point, its label beside it when it is to be written there or selected. Markers
 * only the game master sees are drawn dashed. Scaled against the zoom like the pins; a movable
 * marker is dragged (`moved` after the drag) or moved with the arrow keys once selected.
 */
import { computed } from "vue";

import { useCanvasDrag } from "@/components/canvas/canvasDrag";
import { useAppI18n } from "@/core/i18n";

const props = defineProps<{
  x: number;
  y: number;
  zoom: number;
  number: number;
  label: string;
  showLabel: boolean;
  gmOnly?: boolean;
  selected?: boolean;
  movable?: boolean;
}>();
const emit = defineEmits<{
  select: [];
  drag: [dx: number, dy: number];
  /** The drag ended (or an arrow key moved it): time to store the new point. */
  moved: [];
  nudge: [dx: number, dy: number];
}>();

const { t } = useAppI18n();
const scale = computed(() => Math.min(3, Math.max(0.6, 1 / props.zoom)));
const drag = useCanvasDrag(
  () => props.zoom,
  (dx, dy) => emit("drag", dx, dy),
  () => emit("moved"),
);

const STEPS: Record<string, [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };

function onKey(event: KeyboardEvent): void {
  const step = STEPS[event.key];
  if (!props.movable || !step) return;
  event.preventDefault();
  const size = event.shiftKey ? 40 : 8;
  emit("nudge", step[0] * size, step[1] * size);
}

function onClick(): void {
  if (!drag.wasDragged()) emit("select");
}

const name = computed(() => t("locations.markers.name", { number: props.number, label: props.label }));
</script>

<template>
  <div
    class="absolute size-0"
    :style="{ left: `${x}px`, top: `${y}px`, transform: `scale(${scale})`, transformOrigin: '0 0', zIndex: selected ? 5 : 4 }"
  >
    <button
      type="button"
      class="group absolute bottom-0 left-0 flex -translate-x-1/2 flex-col items-center outline-offset-4"
      :class="movable && 'cursor-grab touch-none active:cursor-grabbing'"
      :aria-label="movable ? t('locations.map.pinMovable', { name }) : name"
      :aria-pressed="selected"
      data-no-pan
      v-bind="movable ? drag : {}"
      @click="onClick"
      @keydown="onKey"
      @keyup="(event) => movable && event.key.startsWith('Arrow') && emit('moved')"
    >
      <span
        class="num flex size-8 items-center justify-center rounded-full border-2 bg-navy-950 font-bold text-parchment-card shadow-soft group-hover:bg-primary"
        :class="[gmOnly ? 'border-dashed border-gold-light' : 'border-parchment-card', selected && 'ring-3 ring-gold-light']"
      >{{ number }}</span>
      <span
        class="h-2.5 w-[3px] bg-navy-950"
        aria-hidden="true"
      />
    </button>
    <span
      v-if="showLabel || selected"
      class="pointer-events-none absolute top-1 left-0 -translate-x-1/2 rounded-control border bg-parchment-card px-2 py-0.5 whitespace-nowrap shadow-soft"
      :class="selected ? 'border-primary' : 'border-line'"
      aria-hidden="true"
    >{{ label }}</span>
  </div>
</template>
