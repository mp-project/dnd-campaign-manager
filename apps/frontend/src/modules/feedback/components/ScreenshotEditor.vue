<script setup lang="ts">
/**
 * The picture of the page before it is sent: dragging over it blacks an area out (`redactions`, in
 * shares of the picture), each can be taken back.
 */
import { computed, onBeforeUnmount, ref, watch } from "vue";

import BaseButton from "@/components/base/BaseButton.vue";
import { useAppI18n } from "@/core/i18n";

import type { Redaction } from "../screenshot";

const props = defineProps<{ picture: HTMLCanvasElement }>();
const redactions = defineModel<Redaction[]>("redactions", { required: true });

const { t } = useAppI18n();
/** Smaller areas are a slip of a click, not a choice. */
const MIN_SHARE = 0.005;

const url = ref<string | null>(null);
const frame = ref<HTMLElement>();
const start = ref<{ x: number; y: number } | null>(null);
const drawing = ref<Redaction | null>(null);

function release(): void {
  if (url.value) URL.revokeObjectURL(url.value);
  url.value = null;
}

watch(
  () => props.picture,
  (picture) => {
    release();
    picture.toBlob((blob) => {
      if (blob && picture === props.picture) url.value = URL.createObjectURL(blob);
    }, "image/webp");
  },
  { immediate: true },
);
onBeforeUnmount(release);

function pointOf(event: PointerEvent): { x: number; y: number } {
  const box = (frame.value as HTMLElement).getBoundingClientRect();
  const share = (value: number) => Math.min(1, Math.max(0, value));
  return { x: share((event.clientX - box.left) / box.width), y: share((event.clientY - box.top) / box.height) };
}

function begin(event: PointerEvent): void {
  if (event.button !== 0) return;
  frame.value?.setPointerCapture(event.pointerId);
  start.value = pointOf(event);
}

function move(event: PointerEvent): void {
  if (!start.value) return;
  const point = pointOf(event);
  drawing.value = {
    x: Math.min(start.value.x, point.x),
    y: Math.min(start.value.y, point.y),
    width: Math.abs(point.x - start.value.x),
    height: Math.abs(point.y - start.value.y),
  };
}

function end(): void {
  const area = drawing.value;
  if (area && area.width > MIN_SHARE && area.height > MIN_SHARE) redactions.value = [...redactions.value, area];
  start.value = null;
  drawing.value = null;
}

const areas = computed(() => [...redactions.value, ...(drawing.value ? [drawing.value] : [])]);
const percent = (share: number) => `${share * 100}%`;
</script>

<template>
  <div class="space-y-2">
    <div
      ref="frame"
      class="relative mx-auto w-fit cursor-crosshair touch-none overflow-hidden rounded-control border border-line-strong select-none"
      @pointerdown.prevent="begin"
      @pointermove="move"
      @pointerup="end"
      @pointercancel="end"
    >
      <img
        v-if="url"
        :src="url"
        :alt="t('feedback.screenshot.alt')"
        :width="picture.width"
        :height="picture.height"
        class="block h-auto max-h-[50dvh] w-auto max-w-full"
        draggable="false"
      >
      <span
        v-for="(area, index) in areas"
        :key="index"
        class="pointer-events-none absolute bg-navy-950"
        :style="{ left: percent(area.x), top: percent(area.y), width: percent(area.width), height: percent(area.height) }"
        aria-hidden="true"
      />
    </div>
    <div class="flex flex-wrap items-center justify-between gap-2">
      <p class="meta">
        {{ t("feedback.screenshot.redactHint") }}
      </p>
      <BaseButton
        v-if="redactions.length"
        variant="ghost"
        size="sm"
        @click="redactions = redactions.slice(0, -1)"
      >
        {{ t("feedback.screenshot.undo") }}
      </BaseButton>
    </div>
  </div>
</template>
