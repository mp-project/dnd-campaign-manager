<script setup lang="ts">
/**
 * Pictures shown whole, one at a time: leafing with buttons and the arrow keys, the picture's title
 * and caption below it, and the buttons the open page adds (`providePictureAction`, the game table
 * shows the picture on the players' board). `index` null keeps it closed.
 */
import { computed } from "vue";

import IconButton from "@/components/base/IconButton.vue";
import ModalDialog from "@/components/content/ModalDialog.vue";
import { useAppI18n } from "@/core/i18n";
import { usePictureActions } from "@/core/ui/pictureActions";

import MediaImage from "./MediaImage.vue";

/** What the viewer needs of a picture. */
export type ViewedPicture = { mediaId: string; altText: string | null; title?: string | null; caption?: string | null };

const props = defineProps<{ campaignId: string; pictures: readonly ViewedPicture[]; title?: string }>();
const index = defineModel<number | null>("index", { required: true });

const { t } = useAppI18n();
const actions = usePictureActions();
const open = computed({
  get: () => index.value !== null && !!props.pictures[index.value],
  set: (value) => {
    if (!value) index.value = null;
  },
});
const picture = computed(() => (index.value === null ? null : (props.pictures[index.value] ?? null)));
const many = computed(() => props.pictures.length > 1);

function leaf(step: number): void {
  if (index.value === null || !many.value) return;
  index.value = (index.value + step + props.pictures.length) % props.pictures.length;
}
</script>

<template>
  <ModalDialog
    v-model="open"
    :title="picture?.title || title || picture?.altText || t('media.picture')"
    width="min(72rem, 100%)"
  >
    <template
      v-if="picture && actions.length"
      #actions
    >
      <component
        :is="action"
        v-for="(action, position) in actions"
        :key="position"
        :campaign-id="campaignId"
        :media-id="picture.mediaId"
      />
    </template>
    <figure
      v-if="picture"
      class="flex flex-col gap-3"
      @keydown.left="leaf(-1)"
      @keydown.right="leaf(1)"
    >
      <div class="relative">
        <MediaImage
          :key="picture.mediaId"
          :campaign-id="campaignId"
          :media-id="picture.mediaId"
          :alt="picture.altText ?? ''"
          variant="display"
          fit="contain"
          class="h-[68dvh] w-full"
        />
        <template v-if="many">
          <IconButton
            icon="ui-chevron-left"
            :label="t('media.viewer.previous')"
            class="absolute top-1/2 left-1 -translate-y-1/2 bg-parchment-card/90 shadow-soft"
            data-track="media.viewer.previous"
            @click="leaf(-1)"
          />
          <IconButton
            icon="ui-chevron-right"
            :label="t('media.viewer.next')"
            class="absolute top-1/2 right-1 -translate-y-1/2 bg-parchment-card/90 shadow-soft"
            data-track="media.viewer.next"
            @click="leaf(1)"
          />
        </template>
      </div>
      <figcaption
        v-if="picture.caption || many"
        class="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 text-ink-2"
      >
        <span>{{ picture.caption }}</span>
        <span
          v-if="many"
          class="text-ink-3 tabular-nums"
        >{{ t("media.viewer.position", { index: (index ?? 0) + 1, count: pictures.length }) }}</span>
      </figcaption>
    </figure>
  </ModalDialog>
</template>
