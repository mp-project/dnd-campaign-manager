<script setup lang="ts">
/**
 * A way between two scenes: a curve in the colour of its route (neutral without one) with an arrow
 * at its end and, where there is something to say, a label: the outcomes it is taken at and its
 * condition in words. A way with a condition is dashed and its label carries a lock, so it reads as
 * "only if" at a glance. The ways of the selected scene stand out, the others step back; the
 * selected way itself is drawn widest.
 */
import { BaseEdge, EdgeLabelRenderer, getBezierPath, type Position } from "@vue-flow/core";
import { computed } from "vue";

import Icon from "@/components/base/Icon.vue";

export type WayEdgeData = {
  /** Key of the route colour (`STORYLINE_ROUTE_COLORS`), or null. */
  routeColor: string | null;
  routeName: string | null;
  /** Labels of the outcomes it is taken at; empty: at every one. */
  outcomes: string[];
  /** The condition's short text (`useConditionText().short`), null without one. */
  condition: string | null;
  emphasis: "normal" | "strong" | "faint";
};

const props = defineProps<{
  id: string;
  sourceX: number;
  sourceY: number;
  targetX: number;
  targetY: number;
  sourcePosition: Position;
  targetPosition: Position;
  data: WayEdgeData;
  selected?: boolean;
}>();

const path = computed(() =>
  getBezierPath({
    sourceX: props.sourceX,
    sourceY: props.sourceY,
    targetX: props.targetX,
    targetY: props.targetY,
    sourcePosition: props.sourcePosition,
    targetPosition: props.targetPosition,
  }),
);
const marker = computed(() => `url(#storyline-way-${props.data.routeColor ?? "NONE"})`);
const width = computed(() => (props.selected ? 5 : props.data.emphasis === "strong" ? 4 : 2.5));
const labelled = computed(() => props.data.outcomes.length > 0 || props.data.condition !== null);
</script>

<template>
  <BaseEdge
    :id="id"
    :path="path[0]"
    :marker-end="marker"
    :interaction-width="24"
    :class="[
      'way-edge',
      `way-${data.routeColor ?? 'NONE'}`,
      data.emphasis === 'faint' && !selected && 'way-faint',
      data.condition !== null && 'way-conditional',
    ]"
    :style="{ strokeWidth: width }"
  />
  <EdgeLabelRenderer v-if="labelled">
    <div
      class="nodrag nopan pointer-events-none absolute flex max-w-60 flex-col items-center gap-0.5 rounded-control border bg-parchment-card px-2.5 py-1.5 text-center shadow-soft"
      :class="[
        selected ? 'border-primary ring-2 ring-primary' : 'border-gold/70',
        data.emphasis === 'faint' && !selected && 'opacity-50',
      ]"
      :style="{ transform: `translate(-50%, -50%) translate(${path[1]}px, ${path[2]}px)` }"
    >
      <span
        v-if="data.outcomes.length > 0"
        class="max-w-full truncate text-sm font-semibold"
        :class="`label-${data.routeColor ?? 'NONE'}`"
      >{{ data.outcomes.join(" · ") }}</span>
      <span
        v-if="data.condition !== null"
        class="flex items-start gap-1 text-xs text-earth"
      >
        <Icon
          name="aktion-gesperrt"
          :size="12"
          class="mt-0.5 shrink-0"
        />
        <span class="line-clamp-2">{{ data.condition }}</span>
      </span>
    </div>
  </EdgeLabelRenderer>
</template>

<style scoped>
/* Outcomes in the colour of the way's route (the text tones of the route colours). */
.label-NONE { color: var(--color-heading); }
.label-BURGUNDY { color: var(--color-brand); }
.label-BLUE { color: var(--color-tag-blue-ink); }
.label-GREEN { color: var(--color-ok); }
.label-GOLD { color: var(--color-earth); }
.label-VIOLET { color: var(--color-violet); }
.label-SAND { color: var(--color-tag-sand-ink); }
.label-ROSE { color: var(--color-tag-rose-ink); }
.label-TEAL { color: var(--color-avatar-teal); }
</style>
