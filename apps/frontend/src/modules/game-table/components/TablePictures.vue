<script setup lang="ts">
/**
 * The pictures of some content at the table (covers and further pictures), to describe it and to show
 * one on the players' board from the whole view (`ShowPictureButton`). Flat: one row, each picture
 * named by its content; `grouped`: one row per content below its name. Nothing while there are none.
 */
import { useQuery } from "@tanstack/vue-query";
import { computed } from "vue";

import PictureGallery from "@/modules/media/components/PictureGallery.vue";
import { assetPicturesQuery } from "@/modules/media/queries";

import { useShownOnBoard } from "../boardShown";

const props = defineProps<{
  campaignId: string;
  sources: readonly { assetId: string; name: string }[];
  grouped?: boolean;
  /** The content whose cover the board shows now (a scene shown by its picture, or its place's). */
  coverShownOf?: string | null;
  /** Side of a square in rem. */
  size?: number;
}>();

const pictures = useQuery(computed(() => assetPicturesQuery(props.campaignId, props.sources.map((source) => source.assetId))));
const named = computed(() => {
  const names = new Map(props.sources.map((source) => [source.assetId, source.name]));
  return (pictures.data.value ?? []).map((picture) => ({ ...picture, label: names.get(picture.assetId) ?? "" }));
});
const board = useShownOnBoard(() => props.campaignId);
const isShown = (picture: { mediaId: string; assetId: string; role: string }) =>
  picture.mediaId === board.mediaId.value || (picture.role === "COVER" && picture.assetId === props.coverShownOf);
const groups = computed(() =>
  props.sources
    .map((source) => ({ ...source, pictures: named.value.filter((picture) => picture.assetId === source.assetId) }))
    .filter((group) => group.pictures.length > 0),
);

</script>

<template>
  <div
    v-if="grouped"
    class="grid gap-5"
  >
    <section
      v-for="group in groups"
      :key="group.assetId"
      class="flow-block grid gap-2"
    >
      <h3 class="label">
        {{ group.name }}
      </h3>
      <PictureGallery
        :campaign-id="campaignId"
        :pictures="group.pictures"
        :size="size ?? 7"
        :marked="(index) => isShown(group.pictures[index]!)"
      />
    </section>
  </div>
  <PictureGallery
    v-else-if="named.length"
    :campaign-id="campaignId"
    :pictures="named"
    :size="size ?? 5"
    :marked="(index) => isShown(named[index]!)"
  />
</template>
