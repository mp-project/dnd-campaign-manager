<script setup lang="ts">
/**
 * One content at the table's chapter "Zeigen": its name (opening it), kind, the ways to show it on
 * the players' board (only its picture, or with its text) and its pictures, the shown one with an eye.
 */
import { computed } from "vue";

import IconButton from "@/components/base/IconButton.vue";
import Icon from "@/components/base/Icon.vue";
import type { IconName } from "@/components/base/iconNames";
import ReferenceName from "@/components/content/ReferenceName.vue";
import { useAppI18n } from "@/core/i18n";
import type { AssetPicture } from "@/modules/media/api";
import PictureGallery from "@/modules/media/components/PictureGallery.vue";

import { useShownOnBoard } from "../boardShown";
import ShowOnBoardButton from "./ShowOnBoardButton.vue";
import ShownMark from "./ShownMark.vue";
import ShowPictureButton from "./ShowPictureButton.vue";

export type Showable = {
  assetId: string;
  assetType: string;
  name: string;
  icon: IconName;
  kind: string;
  open: (() => void) | null;
};

const props = defineProps<{
  campaignId: string;
  entry: Showable;
  pictures: readonly AssetPicture[];
  /** Offers to take it off the list again (content found by searching). */
  removable?: boolean;
}>();
const emit = defineEmits<{ remove: [] }>();

const { t } = useAppI18n();
const board = useShownOnBoard(() => props.campaignId);
const cover = computed(() => props.pictures.find((picture) => picture.role === "COVER") ?? null);
const viewed = computed(() => props.pictures.map((picture) => ({ ...picture, label: props.entry.name })));
const shown = computed(() => board.isShown(props.entry.assetId) || props.pictures.some((picture) => picture.mediaId === board.mediaId.value));
</script>

<template>
  <li class="flow-block grid gap-2 border-b border-line pb-3 last:border-b-0">
    <div class="flex flex-wrap items-center gap-x-3 gap-y-2">
      <span class="relative flex min-w-48 flex-1 items-center gap-2">
        <Icon
          :name="entry.icon"
          :size="20"
          class="shrink-0 text-brand"
        />
        <span class="grid min-w-0">
          <ReferenceName
            :name="entry.name"
            :open="entry.open ?? undefined"
            class="truncate font-semibold"
          />
          <span class="meta truncate">{{ entry.kind }}</span>
        </span>
        <span
          v-if="shown"
          class="relative size-5.5 shrink-0"
        ><ShownMark class="top-0! right-0!" /></span>
      </span>
      <span class="flex flex-wrap items-center gap-1.5">
        <ShowPictureButton
          v-if="cover"
          labelled
          :campaign-id="campaignId"
          :media-id="cover.mediaId"
        />
        <ShowOnBoardButton
          :campaign-id="campaignId"
          :asset-id="entry.assetId"
          :asset-type="entry.assetType"
          :name="entry.name"
          with-text
        />
        <IconButton
          v-if="removable"
          icon="aktion-schliessen"
          size="sm"
          :label="t('game-table.pictures.forget')"
          @click="emit('remove')"
        />
      </span>
    </div>
    <PictureGallery
      v-if="pictures.length"
      :campaign-id="campaignId"
      :pictures="viewed"
      :size="3.5"
      :marked="(index) => viewed[index]?.mediaId === board.mediaId.value"
    />
  </li>
</template>
