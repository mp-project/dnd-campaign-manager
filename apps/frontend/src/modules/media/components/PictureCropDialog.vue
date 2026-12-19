<script setup lang="ts">
/**
 * Chooses the part of a picture that stands for its content: a square to move over the whole
 * picture (pointer or arrow keys) and a slider for how close it goes, with a preview beside it.
 * Emits the crop to store, or null for the whole picture.
 */
import { computed, ref, watch } from "vue";

import BaseButton from "@/components/base/BaseButton.vue";
import RangeField from "@/components/base/RangeField.vue";
import ModalDialog from "@/components/content/ModalDialog.vue";
import { useAppI18n } from "@/core/i18n";

import type { PictureCrop } from "../api";
import { centreOf, CROP_ZOOM_MAX, cropAround, largestSquare } from "../crop";
import MediaImage from "./MediaImage.vue";

const open = defineModel<boolean>({ required: true });
const props = defineProps<{ campaignId: string; mediaId: string; crop: PictureCrop | null; busy?: boolean }>();
const emit = defineEmits<{ save: [crop: PictureCrop | null] }>();

const { t } = useAppI18n();
const stage = ref<HTMLElement>();
const size = ref<{ width: number; height: number } | null>(null);
const chosen = ref<PictureCrop | null>(null);
/** Percent of the largest square. */
const zoom = ref(100);

function reset(): void {
  if (!size.value) return;
  const largest = largestSquare(size.value);
  chosen.value = props.crop ? { ...props.crop } : cropAround(size.value, { x: 0.5, y: 0.5 }, largest);
  zoom.value = Math.round((largest / chosen.value.width) * 100);
}
watch(open, (isOpen) => isOpen && reset());
function onLoaded(loaded: { width: number; height: number }): void {
  const first = !size.value;
  size.value = loaded;
  if (first) reset();
}

function onZoom(percent: number): void {
  zoom.value = percent;
  if (!size.value || !chosen.value) return;
  chosen.value = cropAround(size.value, centreOf(chosen.value, size.value), (largestSquare(size.value) * 100) / percent);
}

function moveBy(x: number, y: number): void {
  if (!size.value || !chosen.value) return;
  const centre = centreOf(chosen.value, size.value);
  chosen.value = cropAround(size.value, { x: centre.x + x, y: centre.y + y }, chosen.value.width);
}

function grab(event: PointerEvent): void {
  if (!stage.value || !size.value || !chosen.value) return;
  const frame = event.currentTarget as HTMLElement;
  const box = stage.value.getBoundingClientRect();
  const { width } = chosen.value;
  const from = centreOf(chosen.value, size.value);
  frame.setPointerCapture(event.pointerId);
  const move = (next: PointerEvent) => {
    chosen.value = cropAround(
      size.value!,
      { x: from.x + (next.clientX - event.clientX) / box.width, y: from.y + (next.clientY - event.clientY) / box.height },
      width,
    );
  };
  frame.addEventListener("pointermove", move);
  frame.addEventListener("lostpointercapture", () => frame.removeEventListener("pointermove", move), { once: true });
}

const STEPS: Record<string, [number, number]> = {
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
  ArrowUp: [0, -1],
  ArrowDown: [0, 1],
};
function onKey(event: KeyboardEvent): void {
  const step = STEPS[event.key];
  if (!step) return;
  event.preventDefault();
  const share = event.shiftKey ? 0.1 : 0.02;
  moveBy(step[0] * share, step[1] * share);
}

const frameStyle = computed(() =>
  chosen.value && size.value
    ? {
        left: `${chosen.value.x * 100}%`,
        top: `${chosen.value.y * 100}%`,
        width: `${chosen.value.width * 100}%`,
        aspectRatio: "1",
      }
    : undefined,
);
const stageStyle = computed(() => {
  const ratio = size.value ? size.value.width / size.value.height : 1;
  return { aspectRatio: String(ratio), width: `min(100%, calc(50dvh * ${ratio}))` };
});
</script>

<template>
  <ModalDialog
    v-model="open"
    :title="t('media.crop.title')"
    width="46rem"
    :busy="busy"
  >
    <div class="grid gap-5">
      <p class="text-ink-2">
        {{ t("media.crop.hint") }}
      </p>
      <div class="flex flex-col items-center gap-5 md:flex-row md:items-start">
        <div class="flex min-w-0 flex-1 justify-center self-stretch">
          <div
            ref="stage"
            class="relative self-start overflow-hidden rounded-control bg-parchment-sunk"
            :style="stageStyle"
          >
            <MediaImage
              :campaign-id="campaignId"
              :media-id="mediaId"
              alt=""
              variant="display"
              class="absolute inset-0 size-full"
              @loaded="onLoaded"
            />
            <div
              v-if="frameStyle"
              class="crop-frame absolute cursor-move touch-none border-2 border-gold-light"
              :style="frameStyle"
              tabindex="0"
              role="group"
              :aria-label="t('media.crop.frame')"
              @pointerdown.prevent="grab"
              @keydown="onKey"
            />
          </div>
        </div>
        <figure class="flex shrink-0 flex-col items-center gap-2">
          <MediaImage
            v-if="chosen"
            :campaign-id="campaignId"
            :media-id="mediaId"
            :crop="chosen"
            alt=""
            variant="display"
            class="size-32 rounded-control border border-gold/60"
          />
          <figcaption class="meta">
            {{ t("media.crop.preview") }}
          </figcaption>
        </figure>
      </div>
      <RangeField
        :model-value="zoom"
        :label="t('media.crop.zoom')"
        :min="100"
        :max="CROP_ZOOM_MAX * 100"
        :step="5"
        @update:model-value="onZoom"
      />
    </div>
    <template #footer>
      <BaseButton
        variant="ghost"
        icon="ui-image"
        :disabled="busy"
        @click="emit('save', null)"
      >
        {{ t("media.crop.whole") }}
      </BaseButton>
      <BaseButton
        variant="primary"
        icon="ui-check"
        :loading="busy"
        :disabled="!chosen"
        @click="emit('save', chosen)"
      >
        {{ t("media.crop.save") }}
      </BaseButton>
    </template>
  </ModalDialog>
</template>

<style scoped>
.crop-frame {
  box-shadow: 0 0 0 100vmax color-mix(in srgb, var(--color-navy-950) 55%, transparent);
}
</style>
