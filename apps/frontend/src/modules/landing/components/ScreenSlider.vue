<script setup lang="ts">
/**
 * Several screenshots of one flow in the order they follow each other, one at a time: swiped, or turned by the arrows
 * and diamonds below. Each carries its step and a caption beneath the frame.
 */
import PagedSlider from "@/components/page/PagedSlider.vue";
import { useAppI18n } from "@/core/i18n";
import type { MessageKey } from "@/core/i18n/keys";

import type { Screen } from "../screens";
import ScreenFrame from "./ScreenFrame.vue";

export type ScreenSlide = { id: string; caption: MessageKey; screen: Screen };

const props = defineProps<{ slides: readonly ScreenSlide[]; label: string }>();
const { t } = useAppI18n();
const stepOf = (slide: ScreenSlide) => props.slides.indexOf(slide) + 1;
</script>

<template>
  <PagedSlider
    :items="slides"
    :item-key="(slide) => slide.id"
    :label="label"
    :rows="1"
    :columns="1"
  >
    <template #default="{ item }">
      <figure>
        <ScreenFrame :screen="item.screen" />
        <figcaption class="mt-3 flex items-baseline gap-3 text-[0.9375rem] text-ink-2">
          <span class="num shrink-0 font-heading font-bold text-brand">{{ stepOf(item) }} / {{ slides.length }}</span>
          <span>{{ t(item.caption) }}</span>
        </figcaption>
      </figure>
    </template>
  </PagedSlider>
</template>
