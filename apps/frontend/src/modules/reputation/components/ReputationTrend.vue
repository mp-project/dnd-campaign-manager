<script setup lang="ts">
/**
 * How the points went: one line over the scale −100..+100 with the zero line. Small (a list row)
 * it is only a sketch beside the number; large (the account) it shows the tier bounds faintly and
 * names each point on hover, or on focus with the arrow keys stepping through the points. The
 * changes themselves are listed beside it as text.
 */
import { computed, ref } from "vue";

import { useAppI18n } from "@/core/i18n";

import { REPUTATION_MAX, REPUTATION_MIN, REPUTATION_TIERS } from "../model";
import { useReputationPoints } from "../points";

const props = defineProps<{ values: readonly number[]; large?: boolean }>();
const { t } = useAppI18n();
const pointsText = useReputationPoints();

const width = computed(() => (props.large ? 560 : 96));
const height = computed(() => (props.large ? 160 : 28));
const pad = computed(() => (props.large ? 8 : 3));

const xOf = (index: number) => {
  const count = props.values.length;
  return count < 2 ? width.value / 2 : pad.value + (index / (count - 1)) * (width.value - 2 * pad.value);
};
const yOf = (points: number) =>
  pad.value + ((REPUTATION_MAX - points) / (REPUTATION_MAX - REPUTATION_MIN)) * (height.value - 2 * pad.value);

const path = computed(() => props.values.map((points, index) => `${index ? "L" : "M"}${xOf(index)},${yOf(points)}`).join(" "));
const bounds = computed(() => REPUTATION_TIERS.slice(1).map(({ min }) => yOf(min - 0.5)));
const summary = computed(() =>
  props.values.length
    ? t("reputation.trend.summary", {
        from: pointsText(props.values[0]!),
        to: pointsText(props.values.at(-1)!),
        count: props.values.length,
      })
    : t("reputation.trend.empty"),
);

const hovered = ref<number | null>(null);

/** Keyboard: focus names the newest point, the arrow keys (and Home/End) step through them. */
function onKey(event: KeyboardEvent): void {
  const last = props.values.length - 1;
  const current = hovered.value ?? last;
  const next =
    event.key === "ArrowLeft" ? Math.max(0, current - 1)
    : event.key === "ArrowRight" ? Math.min(last, current + 1)
    : event.key === "Home" ? 0
    : event.key === "End" ? last
    : null;
  if (next === null) return;
  event.preventDefault();
  hovered.value = next;
}
/** Each point's hit area spans half the way to its neighbours. */
const hitWidth = computed(() => (props.values.length < 2 ? width.value : (width.value - 2 * pad.value) / (props.values.length - 1)));
</script>

<template>
  <figure
    class="relative m-0"
    :class="large ? 'w-full' : 'w-24 shrink-0'"
  >
    <svg
      :viewBox="`0 0 ${width} ${height}`"
      :width="large ? '100%' : width"
      :height="large ? undefined : height"
      role="img"
      :aria-label="summary"
      :tabindex="large && values.length > 1 ? 0 : undefined"
      class="block overflow-visible rounded-control text-ink-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
      preserveAspectRatio="none"
      @focus="large && (hovered = values.length - 1)"
      @blur="hovered = null"
      @keydown="large && onKey($event)"
    >
      <template v-if="large">
        <line
          v-for="y in bounds"
          :key="y"
          x1="0"
          :x2="width"
          :y1="y"
          :y2="y"
          class="stroke-line"
          stroke-dasharray="2 4"
          vector-effect="non-scaling-stroke"
        />
      </template>
      <line
        x1="0"
        :x2="width"
        :y1="yOf(0)"
        :y2="yOf(0)"
        class="stroke-line-strong"
        vector-effect="non-scaling-stroke"
      />
      <path
        v-if="values.length > 1"
        :d="path"
        fill="none"
        stroke="currentColor"
        stroke-width="2"
        stroke-linejoin="round"
        stroke-linecap="round"
        vector-effect="non-scaling-stroke"
        class="text-primary"
      />
      <circle
        v-if="values.length"
        :cx="xOf(values.length - 1)"
        :cy="yOf(values.at(-1)!)"
        :r="large ? 4 : 2.5"
        class="fill-primary stroke-parchment-card"
        stroke-width="2"
        vector-effect="non-scaling-stroke"
      />
      <template v-if="large">
        <circle
          v-if="hovered !== null"
          :cx="xOf(hovered)"
          :cy="yOf(values[hovered]!)"
          r="5"
          class="fill-primary stroke-parchment-card"
          stroke-width="2"
          vector-effect="non-scaling-stroke"
        />
        <rect
          v-for="(points, index) in values"
          :key="index"
          :x="xOf(index) - hitWidth / 2"
          y="0"
          :width="hitWidth"
          :height="height"
          fill="transparent"
          @pointerenter="hovered = index"
          @pointerleave="hovered = null"
        >
          <title>{{ t("reputation.trend.point", { points: pointsText(points), index: index + 1 }) }}</title>
        </rect>
      </template>
    </svg>
    <figcaption
      v-if="large && hovered !== null"
      aria-live="polite"
      class="pointer-events-none absolute top-0 rounded-control bg-parchment-card px-2 py-1 text-[0.8125rem] text-ink shadow-soft"
      :style="{ left: `${(xOf(hovered) / width) * 100}%`, transform: 'translateX(-50%)' }"
    >
      {{ t("reputation.trend.point", { points: pointsText(values[hovered]!), index: hovered + 1 }) }}
    </figcaption>
  </figure>
</template>
