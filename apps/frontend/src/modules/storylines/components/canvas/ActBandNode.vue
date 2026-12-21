<script setup lang="ts">
/**
 * An act on the storyline canvas: an opaque parchment area behind its scenes with the theme's double
 * frame (gold outside, a fine line inside) and a soft shadow, so it stands off the darker canvas; its
 * title as an eyebrow with the number of scenes and the summary below, acts set apart by alternating
 * parchment tones, the area of scenes in no act dashed and lighter. The act's side scenes lie in a
 * dashed lane of their own ("Nebenschauplätze", `band.sideLane`), apart from the ways.
 *
 * - `over`: a scene of another act is dragged over it; the band lights up and says that letting go
 *   moves the scene into this act.
 * - `changed`: the draft moves a scene into this act (not saved yet); the band stays lit in gold.
 *
 * While a scene is dragged, `ghost` shows where it lands as a skeleton of a card ("Neuer Platz";
 * snapped to its neighbours, inserted before another scene, or the nearest free place), and `before`
 * its old place as a dashed placeholder ("Vorher"), so one sees where it was and Escape can cancel.
 *
 * Selected (`selected`) and with `resize`, the band shows grips at its right edge, its lower edge
 * and the corner between: pulled, they give the act room for more columns or rows of scenes in
 * whole places (`step`), down to none beyond its scenes.
 */
import { useVueFlow } from "@vue-flow/core";
import { computed, ref } from "vue";

import Icon from "@/components/base/Icon.vue";
import Skeleton from "@/components/base/Skeleton.vue";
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
  /** Where a dragged scene lands in this band (relative to the band). */
  ghost?: Point;
  /** Where a dragged scene of this band was before (relative to the band). */
  before?: Point;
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
  if (props.state === "over") return "border-2 border-primary bg-primary-soft ring-4 ring-primary/25";
  if (props.state === "changed") return "band-framed band-changed border-gold";
  if (loose.value) return "border-2 border-dashed border-line-strong bg-parchment/80";
  return props.data.index % 2 === 0 ? "band-framed border-gold bg-parchment" : "band-framed border-gold bg-parchment-card";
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

</script>

<template>
  <section
    class="pointer-events-none relative flex size-full flex-col overflow-hidden rounded-card transition-colors duration-150"
    :class="[surface, data.selected && (surface.includes('band-framed') ? 'band-selected' : 'ring-4 ring-gold/60')]"
    :style="{ width: `${data.band.width}px`, height: `${data.band.height}px` }"
  >
    <header class="flex h-14 shrink-0 flex-col justify-center px-7 pt-2">
      <p class="flex items-baseline gap-3">
        <span
          class="eyebrow truncate"
          :class="state === 'over' ? 'text-brand' : loose ? 'text-ink-2' : 'text-earth'"
        >{{ title }}</span>
        <span class="meta num shrink-0">{{ t("storylines.contents.scenes", data.count, { count: data.count }) }}</span>
      </p>
      <p
        v-if="state === 'over'"
        class="flex items-center gap-1.5 truncate text-sm font-semibold text-brand"
      >
        <Icon
          name="aktion-verschieben"
          :size="16"
        />
        {{ t("storylines.canvas.dropIntoAct", { act: title }) }}
      </p>
      <p
        v-else-if="data.band.summary"
        class="meta truncate"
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
      v-if="data.band.sideLane"
      class="absolute flex rounded-card border-2 border-dashed border-tag-blue-ink/50 bg-tag-blue/30 px-3"
      :class="data.band.sideLane.labelBelow ? 'items-end pb-1.5' : 'items-start pt-1.5'"
      :style="{
        left: `${data.band.sideLane.x}px`,
        top: `${data.band.sideLane.y}px`,
        width: `${data.band.sideLane.width}px`,
        height: `${data.band.sideLane.height}px`,
      }"
    >
      <span class="eyebrow flex items-center gap-1.5 text-tag-blue-ink">
        <Icon
          name="ui-compass"
          :size="16"
        />
        {{ t("storylines.canvas.sideLane") }}
      </span>
    </div>
    <div
      v-if="data.before"
      class="band-before absolute flex items-start rounded-card border-2 border-dashed border-line-strong p-3"
      :style="{ left: `${data.before.x}px`, top: `${data.before.y}px`, width: `${SCENE_CARD.width}px`, height: `${SCENE_CARD.height}px` }"
    >
      <span class="eyebrow flex items-center gap-1.5 text-ink-3">
        <Icon
          name="aktion-zurueck"
          :size="16"
        />
        {{ t("storylines.canvas.before") }}
      </span>
    </div>
    <div
      v-if="data.ghost"
      class="band-landing absolute flex flex-col gap-2.5 overflow-hidden rounded-card border-2 border-gold bg-parchment-card p-3 shadow-soft"
      :style="{ left: `${data.ghost.x}px`, top: `${data.ghost.y}px`, width: `${SCENE_CARD.width}px`, height: `${SCENE_CARD.height}px` }"
    >
      <span class="eyebrow flex items-center gap-1.5 text-earth">
        <Icon
          name="ui-pin"
          :size="16"
        />
        {{ t("storylines.canvas.landing") }}
      </span>
      <Skeleton
        shape="heading"
        width="70%"
      />
      <Skeleton :lines="2" />
    </div>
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

<style scoped>
/* The theme's double frame (`.frame-double`) with a soft shadow, so the act stands off the canvas. */
.band-framed {
  border-width: 1px;
  box-shadow:
    inset 0 0 0 4px var(--color-parchment),
    inset 0 0 0 5px var(--color-gold-soft),
    var(--shadow-soft);
}

/* Selected: a gold ring outside the frame (Tailwind's ring would be replaced by the shadow above). */
.band-framed.band-selected {
  box-shadow:
    inset 0 0 0 4px var(--color-parchment),
    inset 0 0 0 5px var(--color-gold-soft),
    0 0 0 4px color-mix(in srgb, var(--color-gold) 60%, transparent),
    var(--shadow-soft);
}

.band-changed {
  background: color-mix(in srgb, var(--color-gold-soft) 35%, var(--color-parchment));
}
</style>
