<script setup lang="ts">
/**
 * A place as a card on the planning board (world coordinates of its top left corner, size
 * `BOARD_CARD`). The whole card is dragged; once selected the arrow keys move it (Shift: further).
 * "Ansehen" opens the place, "Board öffnen" the board of the places inside it.
 */
import Icon from "@/components/base/Icon.vue";
import type { IconName } from "@/components/base/iconNames";
import { useCanvasDrag } from "@/components/canvas/canvasDrag";
import { useAppI18n } from "@/core/i18n";

import { BOARD_CARD } from "../mapEditing";

const props = defineProps<{
  x: number;
  y: number;
  zoom: number;
  name: string;
  kind: string;
  icon: IconName;
  /** How many places lie inside. */
  inside: number;
  selected?: boolean;
  movable?: boolean;
  changed?: boolean;
}>();
const emit = defineEmits<{
  select: [];
  view: [];
  openBoard: [];
  drag: [dx: number, dy: number];
  nudge: [dx: number, dy: number];
}>();

const { t } = useAppI18n();
const drag = useCanvasDrag(
  () => props.zoom,
  (dx, dy) => emit("drag", dx, dy),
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
</script>

<template>
  <article
    class="absolute flex flex-col rounded-card border bg-parchment-card p-4 shadow-soft"
    :class="[
      selected ? 'border-2 border-primary ring-3 ring-primary-soft' : changed ? 'border-2 border-dashed border-gold' : 'border-gold/80',
      movable && 'cursor-grab touch-none active:cursor-grabbing',
    ]"
    :style="{ left: `${x}px`, top: `${y}px`, width: `${BOARD_CARD.width}px`, height: `${BOARD_CARD.height}px`, zIndex: selected ? 3 : 2 }"
    data-no-pan
    v-bind="movable ? drag : {}"
  >
    <button
      type="button"
      class="flex min-w-0 items-start gap-3 text-left outline-offset-4"
      :aria-label="movable ? t('locations.map.pinMovable', { name }) : name"
      :aria-pressed="selected"
      @click="onClick"
      @keydown="onKey"
    >
      <Icon
        :name="icon"
        :size="24"
        class="mt-1 shrink-0 text-brand"
      />
      <span class="min-w-0">
        <span class="block text-ink-2">{{ kind }}</span>
        <span class="block truncate font-heading text-[1.375rem] text-heading">{{ name }}</span>
        <span class="block text-ink-2">{{ t("locations.map.placesInside", inside, { count: inside }) }}</span>
      </span>
    </button>
    <div class="mt-auto flex items-center gap-4 border-t border-line pt-2">
      <button
        type="button"
        class="inline-flex min-h-11 items-center gap-1 text-brand hover:underline"
        @click="emit('view')"
      >
        {{ t("locations.map.view") }}
      </button>
      <button
        v-if="inside > 0"
        type="button"
        class="inline-flex min-h-11 items-center gap-1 text-brand hover:underline"
        @click="emit('openBoard')"
      >
        {{ t("locations.map.openBoard") }}
        <Icon
          name="ui-chevron-right"
          :size="16"
        />
      </button>
    </div>
  </article>
</template>
