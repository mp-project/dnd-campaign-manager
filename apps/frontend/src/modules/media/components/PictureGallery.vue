<script setup lang="ts">
/**
 * Pictures as a row of squares that wraps; a click shows them whole in `PictureViewer`, where one
 * can leaf through all of them. `label` names each square for screen readers (the content it shows);
 * `marked` pictures carry an eye (the game table: shown on the players' board right now).
 */
import Icon from "@/components/base/Icon.vue";
import { ref } from "vue";

import { useAppI18n } from "@/core/i18n";

import MediaImage from "./MediaImage.vue";
import PictureViewer, { type ViewedPicture } from "./PictureViewer.vue";

withDefaults(
  defineProps<{
    campaignId: string;
    pictures: readonly (ViewedPicture & { label?: string })[];
    /** Side of a square in rem. */
    size?: number;
    marked?: (index: number) => boolean;
  }>(),
  { size: 6 },
);

const { t } = useAppI18n();
const shown = ref<number | null>(null);
</script>

<template>
  <ul class="flex flex-wrap gap-1.5">
    <li
      v-for="(picture, index) in pictures"
      :key="`${picture.mediaId}-${index}`"
      class="relative"
    >
      <span
        v-if="marked?.(index)"
        class="pointer-events-none absolute -top-1.5 -right-1.5 z-1 flex size-5.5 items-center justify-center rounded-full bg-gold text-navy-950 shadow-soft ring-2 ring-parchment-card"
      >
        <Icon
          name="ui-eye"
          :size="14"
        />
        <span class="sr-only">{{ t("media.gallery.marked") }}</span>
      </span>
      <button
        type="button"
        :class="marked?.(index) && 'ring-2 ring-gold'"
        class="block cursor-zoom-in overflow-hidden rounded-control border border-gold/60 bg-parchment-sunk transition-shadow hover:ring-2 hover:ring-gold/60"
        :style="{ width: `${size}rem`, height: `${size}rem` }"
        :aria-label="t('media.wholeNamed', { name: picture.label ?? picture.title ?? picture.altText ?? t('media.picture') })"
        :title="picture.caption ?? picture.title ?? picture.label ?? undefined"
        data-track="media.gallery.open"
        @click="shown = index"
      >
        <MediaImage
          :campaign-id="campaignId"
          :media-id="picture.mediaId"
          :alt="picture.altText ?? ''"
          variant="thumbnail"
          class="size-full"
        />
      </button>
    </li>
  </ul>
  <PictureViewer
    v-model:index="shown"
    :campaign-id="campaignId"
    :pictures="pictures"
  />
</template>
