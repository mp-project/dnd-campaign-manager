<script setup lang="ts">
/**
 * The encounter's battle map to look at: its picture (role `BATTLEMAP`; players get it only when it
 * is shown to them) with the grid drawn over it as SVG, independent of any renderer: `cellsAcross`
 * cells span the picture's width, each 5 feet, shifted by the offsets (fractions of a cell). Nothing
 * shows while there is no picture the viewer may see.
 */
import { useQuery } from "@tanstack/vue-query";
import { computed, ref, useId } from "vue";

import { useAppI18n } from "@/core/i18n";
import { useDistance } from "@/modules/campaign-settings/distance";
import MediaImage from "@/modules/media/components/MediaImage.vue";
import { assetCoversQuery } from "@/modules/media/queries";

import type { Battlemap } from "../api";
import BattlemapGrid from "./BattlemapGrid.vue";

const props = defineProps<{ campaignId: string; assetId: string; battlemap: Battlemap | null }>();

const { t } = useAppI18n();
const distance = useDistance();
const headingId = useId();

const pictures = useQuery(computed(() => assetCoversQuery(props.campaignId, [props.assetId], "BATTLEMAP")));
const picture = computed(() => pictures.data.value?.get(props.assetId) ?? null);

/** The picture's own size once it loaded; the frame keeps a wide shape until then. */
const size = ref<{ width: number; height: number } | null>(null);
const ratio = computed(() => (size.value ? size.value.width / size.value.height : 16 / 9));

/** The grid, when it is shown. */
const grid = computed(() => (props.battlemap?.showGrid ? props.battlemap : null));
</script>

<template>
  <section
    v-if="picture"
    class="grid gap-2"
    :aria-labelledby="headingId"
  >
    <h3
      :id="headingId"
      class="battlemap-heading"
    >
      {{ t("encounters.dialog.battlemap") }}
    </h3>
    <figure class="grid gap-1">
      <div
        class="relative w-full overflow-hidden rounded-card border border-line"
        :style="{ aspectRatio: String(ratio) }"
      >
        <MediaImage
          :campaign-id="campaignId"
          :media-id="picture.mediaId"
          :alt="picture.altText ?? ''"
          variant="display"
          class="absolute inset-0 size-full"
          @loaded="size = $event"
        />
        <BattlemapGrid
          v-if="grid"
          :battlemap="grid"
          :ratio="ratio"
        />
      </div>
      <figcaption
        v-if="grid"
        class="meta"
      >
        {{ t("encounters.dialog.battlemapScale", { count: grid.cellsAcross, size: distance.format(5) }) }}
      </figcaption>
    </figure>
  </section>
</template>

<style scoped>
.battlemap-heading {
  border-bottom: 1px solid var(--color-gold-soft);
  padding-bottom: 0.25rem;
  font-family: var(--font-heading);
  font-size: 1.0625rem;
  font-weight: 700;
  color: var(--color-brand);
}
</style>
