<script setup lang="ts">
/**
 * The further pictures of one content in its overview (players only those shown with it), below a
 * heading; nothing while it has none.
 */
import { useQuery } from "@tanstack/vue-query";
import { computed } from "vue";

import { useAppI18n } from "@/core/i18n";

import { assetPicturesQuery } from "../queries";
import PictureGallery from "./PictureGallery.vue";

const props = defineProps<{ campaignId: string; assetId: string | null | undefined }>();

const { t } = useAppI18n();
const pictures = useQuery(
  computed(() => ({ ...assetPicturesQuery(props.campaignId, props.assetId ? [props.assetId] : []), enabled: !!props.assetId })),
);
const gallery = computed(() => (pictures.data.value ?? []).filter((picture) => picture.role === "GALLERY"));
</script>

<template>
  <section
    v-if="gallery.length"
    class="flex flex-col gap-2"
  >
    <h3 class="dialog-heading">
      {{ t("media.gallery.title") }}
    </h3>
    <PictureGallery
      :campaign-id="campaignId"
      :pictures="gallery"
    />
  </section>
</template>
