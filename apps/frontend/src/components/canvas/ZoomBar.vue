<script setup lang="ts">
/**
 * The zoom controls of a `PanZoomCanvas` (− / level / + / fit), placed in its overlay. The level is
 * relative to the fitted view (100 % = the whole surface visible).
 */
import { computed } from "vue";

import Icon from "@/components/base/Icon.vue";
import { useAppI18n } from "@/core/i18n";

/** What the bar needs of the surface (its exposed state). */
type ZoomTarget = { view: { k: number }; baseK: number; zoom(factor: number): void; fit(): void };

const props = withDefaults(defineProps<{ target: ZoomTarget | null; step?: number }>(), { step: 1.25 });

const { t } = useAppI18n();
const level = computed(() => (props.target ? Math.round((props.target.view.k / (props.target.baseK || 1)) * 100) : 100));
</script>

<template>
  <div
    class="flex items-stretch overflow-hidden rounded-control border border-line bg-parchment-card shadow-soft"
    data-no-pan
  >
    <button
      type="button"
      class="flex size-11 items-center justify-center hover:bg-parchment-sunk"
      :aria-label="t('common.canvas.zoomOut')"
      @click="target?.zoom(1 / step)"
    >
      <Icon
        name="aktion-zoom-minus"
        :size="20"
      />
    </button>
    <span
      class="num flex w-16 items-center justify-center border-x border-line text-ink-2"
      aria-live="polite"
    >{{ t("common.canvas.level", { level }) }}</span>
    <button
      type="button"
      class="flex size-11 items-center justify-center hover:bg-parchment-sunk"
      :aria-label="t('common.canvas.zoomIn')"
      @click="target?.zoom(step)"
    >
      <Icon
        name="aktion-zoom-plus"
        :size="20"
      />
    </button>
    <button
      type="button"
      class="flex size-11 items-center justify-center border-l border-line hover:bg-parchment-sunk"
      :aria-label="t('common.canvas.fit')"
      @click="target?.fit()"
    >
      <Icon
        name="aktion-vollbild"
        :size="20"
      />
    </button>
  </div>
</template>
