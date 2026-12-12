<script setup lang="ts">
/**
 * An act on the storyline canvas: a band behind its scenes with a navy head (title, number of
 * scenes, summary), acts set apart by alternating surfaces, the band of scenes in no act dashed.
 *
 * - `over`: a scene of another act is dragged over it; the band lights up and says that letting go
 *   moves the scene into this act.
 * - `changed`: the draft moves a scene into this act (not saved yet); the band stays lit in gold.
 *
 * While a scene is dragged, `ghost` outlines where it would land when that isn't under the pointer
 * (snapped to its neighbours, or inserted before another scene).
 *
 * Selected (`selected`) and with `resize`, the band shows grips at its right edge, its lower edge
 * and the corner between: pulled, they give the act room for more columns or rows of scenes in
 * whole places (`step`), down to none beyond its scenes.
 */
import { useVueFlow } from "@vue-flow/core";
import { computed, ref } from "vue";

import Icon from "@/components/base/Icon.vue";
import { useAppI18n } from "@/core/i18n";

import { type ActBand, type ActRoom, type Point, SCENE_CARD } from "../../canvasLayout";

export type ActBandData = {
  band: ActBand;
  /** The act the focus shows (always lit there). */
  current: boolean;
  /** Its place among the acts, for the alternating surfaces. */
  index: number;
  /** Its scenes on the canvas. */
  count: number;
  /** Where a dragged scene would land in this band, when not under the pointer (relative to the band). */
  ghost?: { x: number; y: number };
  /** The band is selected. */
  selected?: boolean;
  /** Extra room the act was given by hand. */
  room?: ActRoom;
  /** One place for a scene across and down (world units). */
  step?: Point;
  /** Gives the act other extra room (only where it may be changed). */
  resize?: (room: ActRoom) => void;
};

const props = defineProps<{ data: ActBandData; state: "over" | "changed" | null }>();

const { t } = useAppI18n();
/** The zoom of the canvas, to turn pulled pixels into places. */
const { viewport } = useVueFlow();
const title = computed(() => props.data.band.title ?? t("storylines.tree.noAct"));
const loose = computed(() => props.data.band.title === null);

const surface = computed(() => {
  if (props.state === "over") return "border-primary bg-primary-soft ring-4 ring-primary/30";
  if (props.state === "changed") return "border-gold bg-gold-soft";
  if (loose.value) return "border-dashed border-line-strong bg-parchment/40";
  return props.data.index % 2 === 0 ? "border-gold/70 bg-parchment-card/70" : "border-gold/70 bg-parchment/80";
});
/** Pulling a grip: where it started and the room the act had then. */
const pulling = ref<{ axis: "x" | "y" | "xy"; x: number; y: number; room: ActRoom } | null>(null);

function startPull(event: PointerEvent, axis: "x" | "y" | "xy"): void {
  if (!props.data.resize || event.button !== 0) return;
  event.preventDefault();
  event.stopPropagation();
  (event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
  pulling.value = { axis, x: event.clientX, y: event.clientY, room: props.data.room ?? { columns: 0, rows: 0 } };
}

function pull(event: PointerEvent): void {
  const start = pulling.value;
  const { step, resize } = props.data;
  if (!start || !step || !resize) return;
  const zoom = viewport.value.zoom || 1;
  // A place counts once more than half of it is pulled.
  const columns = start.axis === "y" ? start.room.columns : Math.max(0, start.room.columns + Math.round((event.clientX - start.x) / zoom / step.x));
  const rows = start.axis === "x" ? start.room.rows : Math.max(0, start.room.rows + Math.round((event.clientY - start.y) / zoom / step.y));
  const now = props.data.room ?? { columns: 0, rows: 0 };
  if (columns !== now.columns || rows !== now.rows) resize({ columns, rows });
}

const head = computed(() => {
  if (props.state === "over") return "bg-primary text-parchment-card";
  if (loose.value) return "bg-parchment-sunk text-ink-2";
  return "bg-navy-900 text-parchment-card";
});
</script>

<template>
  <section
    class="pointer-events-none relative flex size-full flex-col overflow-hidden rounded-card border-2 shadow-soft transition-colors duration-150"
    :class="[surface, data.selected && 'ring-4 ring-gold/60']"
    :style="{ width: `${data.band.width}px`, height: `${data.band.height}px` }"
  >
    <header
      class="flex h-12 shrink-0 flex-col justify-center px-5 transition-colors duration-150"
      :class="head"
    >
      <p class="flex items-baseline gap-3">
        <span class="truncate font-display text-lg tracking-wide">{{ title }}</span>
        <span class="num shrink-0 text-sm opacity-80">{{ t("storylines.contents.scenes", data.count, { count: data.count }) }}</span>
      </p>
      <p
        v-if="state === 'over'"
        class="flex items-center gap-1.5 truncate text-sm font-semibold"
      >
        <Icon
          name="aktion-verschieben"
          :size="16"
        />
        {{ t("storylines.canvas.dropIntoAct", { act: title }) }}
      </p>
      <p
        v-else-if="data.band.summary"
        class="truncate text-sm opacity-80"
      >
        {{ data.band.summary }}
      </p>
    </header>
    <p
      v-if="data.band.empty"
      class="px-5 pt-6 text-center text-sm text-ink-3"
    >
      {{ t("storylines.dialog.emptyAct") }}
    </p>
    <div
      v-if="data.ghost"
      class="absolute rounded-card border-2 border-dashed border-primary bg-primary-soft/60"
      :style="{ left: `${data.ghost.x}px`, top: `${data.ghost.y}px`, width: `${SCENE_CARD.width}px`, height: `${SCENE_CARD.height}px` }"
    />
    <template v-if="data.selected && data.resize">
      <span
        v-for="grip in (['x', 'y', 'xy'] as const)"
        :key="grip"
        class="band-grip nodrag nopan pointer-events-auto absolute flex items-center justify-center rounded-control bg-navy-900 text-parchment-card shadow-soft"
        :class="{
          'right-1 top-1/2 h-16 w-5 -translate-y-1/2 cursor-ew-resize': grip === 'x',
          'bottom-1 left-1/2 h-5 w-16 -translate-x-1/2 cursor-ns-resize': grip === 'y',
          'bottom-1 right-1 size-6 cursor-nwse-resize': grip === 'xy',
        }"
        :title="t('storylines.canvas.room.grip')"
        aria-hidden="true"
        @pointerdown="startPull($event, grip)"
        @pointermove="pull"
        @pointerup="pulling = null"
        @pointercancel="pulling = null"
      >
        <Icon
          :name="grip === 'x' ? 'ui-chevron-right' : grip === 'y' ? 'ui-chevron-down' : 'ui-plus'"
          :size="16"
        />
      </span>
    </template>
  </section>
</template>
