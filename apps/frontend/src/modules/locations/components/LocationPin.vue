<script setup lang="ts">
/**
 * A place on a map (world coordinates in px). Its tip sits exactly on the point; pin and name are
 * scaled against the zoom, so they stay readable. A movable pin is dragged with the pointer or,
 * once selected, moved with the arrow keys (Shift: further).
 */
import { computed } from "vue";

import Icon from "@/components/base/Icon.vue";
import type { IconName } from "@/components/base/iconNames";
import { useCanvasDrag } from "@/components/canvas/canvasDrag";
import { useAppI18n } from "@/core/i18n";

const props = defineProps<{
  x: number;
  y: number;
  zoom: number;
  name: string;
  icon: IconName;
  selected?: boolean;
  movable?: boolean;
  /** Changed and not saved yet. */
  changed?: boolean;
}>();
const emit = defineEmits<{
  select: [];
  /** World distances while dragging. */
  drag: [dx: number, dy: number];
  /** Arrow keys: a step in screen pixels. */
  nudge: [dx: number, dy: number];
}>();

const { t } = useAppI18n();
const scale = computed(() => Math.min(3, Math.max(0.6, 1 / props.zoom)));
const drag = useCanvasDrag(
  () => props.zoom,
  (dx, dy) => emit("drag", dx, dy),
);
const listeners = computed(() => (props.movable ? drag : {}));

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
</script>

<template>
  <div
    class="absolute size-0"
    :style="{ left: `${x}px`, top: `${y}px`, transform: `scale(${scale})`, transformOrigin: '0 0', zIndex: selected ? 3 : 2 }"
  >
    <button
      type="button"
      class="group absolute bottom-0 left-0 flex -translate-x-1/2 flex-col items-center outline-offset-4"
      :class="movable && 'cursor-grab touch-none active:cursor-grabbing'"
      :aria-label="movable ? t('locations.map.pinMovable', { name }) : name"
      :aria-pressed="selected"
      data-no-pan
      v-bind="listeners"
      @click="onClick"
      @keydown="onKey"
    >
      <span
        class="flex items-center justify-center rounded-full transition-shadow"
        :class="selected ? 'bg-parchment-card/90 p-1.5 ring-3 ring-gold-light' : 'p-0'"
      >
        <span
          class="flex size-10 items-center justify-center rounded-full border-2 bg-brand text-parchment-card shadow-soft group-hover:bg-primary"
          :class="changed ? 'border-gold-light border-dashed' : 'border-parchment-card'"
        >
          <Icon
            :name="icon"
            :size="20"
          />
        </span>
      </span>
      <span
        class="h-4 w-[3px] bg-brand"
        aria-hidden="true"
      />
    </button>
    <span
      class="pointer-events-none absolute top-1 left-0 -translate-x-1/2 rounded-control border bg-parchment-card px-3 py-1 whitespace-nowrap shadow-soft"
      :class="selected ? 'border-primary' : 'border-line'"
      aria-hidden="true"
    >{{ name }}</span>
  </div>
</template>
