<script setup lang="ts">
/**
 * Planning the battle map in the encounter's editor: its picture (role `BATTLEMAP`, saved at once by
 * the picker, which also decides whether players see it) and a grid laid over it, saved with the
 * encounter. One cell is always 5 feet; a preset (fine/medium/coarse) or the slider sets how many
 * cells span the picture's width, the offsets align the grid with walls or tiles, colour and opacity
 * make it readable. The preview pans and zooms, so the grid can be aligned in detail; it always
 * shows the grid with a sample cell and a scale of two cells, also while the grid is hidden.
 */
import { useQuery } from "@tanstack/vue-query";
import { computed, ref, useTemplateRef } from "vue";

import BaseButton from "@/components/base/BaseButton.vue";
import Icon from "@/components/base/Icon.vue";
import RangeField from "@/components/base/RangeField.vue";
import SegmentedControl from "@/components/base/SegmentedControl.vue";
import ToggleSwitch from "@/components/base/ToggleSwitch.vue";
import PanZoomCanvas from "@/components/canvas/PanZoomCanvas.vue";
import ZoomBar from "@/components/canvas/ZoomBar.vue";
import InfoNote from "@/components/page/InfoNote.vue";
import { useAppI18n } from "@/core/i18n";
import { useDistance } from "@/modules/campaign-settings/distance";
import CoverPicker from "@/modules/media/components/CoverPicker.vue";
import MediaImage from "@/modules/media/components/MediaImage.vue";
import { assetCoversQuery } from "@/modules/media/queries";

import { battlemapOf, blankGrid, type EncounterForm } from "../encounterEditing";
import { CELL_FEET, GRID_PRESETS, gridCells } from "../model";
import BattlemapGrid from "./BattlemapGrid.vue";

const form = defineModel<EncounterForm>("form", { required: true });
const props = defineProps<{
  campaignId: string;
  /** The stored encounter's asset and name; null before it is saved (no picture yet). */
  assetId: string | null;
  name: string;
}>();

const { t } = useAppI18n();
const distance = useDistance();
const surface = useTemplateRef<InstanceType<typeof PanZoomCanvas>>("surface");

const pictures = useQuery(
  computed(() => ({ ...assetCoversQuery(props.campaignId, props.assetId ? [props.assetId] : [], "BATTLEMAP"), enabled: !!props.assetId })),
);
const picture = computed(() => (props.assetId ? (pictures.data.value?.get(props.assetId) ?? null) : null));

/** The preview's world: a fixed width, the height from the picture's shape once it loaded; the frame
 * takes the same shape (up to a height), so the picture fills it without empty bands. */
const WIDTH = 1000;
const ratio = ref(3 / 2);
function onLoaded(size: { width: number; height: number }): void {
  if (size.width > 0 && size.height > 0) ratio.value = size.width / size.height;
}

const grid = computed(() => form.value.grid);
/** The grid in the API's terms (offsets as fractions), for drawing. */
const shown = computed(() => battlemapOf(grid.value));
const cells = computed(() => gridCells(shown.value, ratio.value));

/** "Free" once chosen, or whenever the number of cells is none of the presets. */
const choseFree = ref(false);
const preset = computed({
  get: () => (choseFree.value ? "free" : (GRID_PRESETS.find((entry) => entry.cells === grid.value.cellsAcross)?.id ?? "free")),
  set: (value: string) => {
    const chosen = GRID_PRESETS.find((entry) => entry.id === value);
    choseFree.value = !chosen;
    // A preset starts the grid at the picture's corner again.
    if (chosen) Object.assign(form.value.grid, { cellsAcross: chosen.cells, offsetX: 0, offsetY: 0 });
  },
});
// i18n-dynamic: encounters.planner.presets.*
const presetOptions = computed(() => [
  ...GRID_PRESETS.map((entry) => ({ value: entry.id as string, label: t(`encounters.planner.presets.${entry.id}`) })),
  { value: "free", label: t("encounters.planner.presets.free") },
]);
const colorOptions = computed(() => [
  { value: "LIGHT" as const, label: t("encounters.planner.light") },
  { value: "DARK" as const, label: t("encounters.planner.dark") },
]);

function addGrid(): void {
  form.value.grid = blankGrid();
  form.value.hasGrid = true;
}
</script>

<template>
  <div class="flex flex-col gap-5">
    <InfoNote icon="ui-grid">
      {{ t("encounters.planner.intro", { cell: distance.format(CELL_FEET) }) }}
    </InfoNote>

    <CoverPicker
      v-if="assetId"
      :campaign-id="campaignId"
      :asset-id="assetId"
      :default-alt="t('encounters.planner.defaultAlt', { name })"
      role="BATTLEMAP"
    />
    <InfoNote v-else>
      {{ t("encounters.planner.pictureAfterSave") }}
    </InfoNote>

    <template v-if="form.hasGrid">
      <figure
        v-if="picture"
        class="flex flex-col gap-2"
      >
        <PanZoomCanvas
          ref="surface"
          :world-width="WIDTH"
          :world-height="Math.round(WIDTH / ratio)"
          page-scroll
          class="max-h-[min(60vh,32rem)] w-full rounded-card border border-gold bg-navy-950"
          :style="{ aspectRatio: String(ratio) }"
          role="region"
          :aria-label="t('encounters.planner.preview')"
        >
          <MediaImage
            :campaign-id="campaignId"
            :media-id="picture.mediaId"
            :alt="picture.altText ?? ''"
            variant="display"
            class="pointer-events-none absolute inset-0 size-full"
            @loaded="onLoaded"
          />
          <BattlemapGrid
            :battlemap="shown"
            :ratio="ratio"
            :sample="distance.format(CELL_FEET * 2)"
          />
        </PanZoomCanvas>
        <!-- The zoom controls sit below the preview, so they hide nothing of a small picture. -->
        <div class="flex flex-wrap items-center justify-between gap-3">
          <figcaption class="flex flex-wrap items-center gap-x-4 gap-y-1 text-ink-2">
            <span class="inline-flex items-center gap-1.5">
              <Icon
                name="ui-grid"
                :size="16"
                class="text-gold"
              />
              {{ t("encounters.planner.cells", { columns: cells.columns, rows: cells.rows }) }}
            </span>
            <span class="inline-flex items-center gap-1.5">
              <Icon
                name="ui-move"
                :size="16"
                class="text-gold"
              />
              {{
                t("encounters.planner.area", {
                  width: distance.format(cells.columns * CELL_FEET),
                  height: distance.format(cells.rows * CELL_FEET),
                })
              }}
            </span>
            <span v-if="!grid.showGrid">{{ t("encounters.planner.hiddenNote") }}</span>
          </figcaption>
          <ZoomBar :target="surface" />
        </div>
      </figure>
      <InfoNote
        v-else-if="assetId"
        tone="warn"
      >
        {{ t("encounters.planner.noPicture") }}
      </InfoNote>

      <section class="flex flex-col gap-4">
        <div>
          <p class="label mb-2">
            {{ t("encounters.planner.cellsAcross") }}
          </p>
          <SegmentedControl
            v-model="preset"
            :options="presetOptions"
            :label="t('encounters.planner.cellsAcross')"
          />
          <p class="meta mt-1.5">
            {{ t("encounters.planner.cellsAcrossHint", { fine: GRID_PRESETS[0].cells, medium: GRID_PRESETS[1].cells, coarse: GRID_PRESETS[2].cells }) }}
          </p>
        </div>
        <RangeField
          v-model="form.grid.cellsAcross"
          :label="t('encounters.planner.cellsSlider')"
          :min="8"
          :max="64"
          :unit="t('encounters.planner.cellsUnit')"
          @update:model-value="choseFree = true"
        />
        <RangeField
          v-model="form.grid.offsetX"
          :label="t('encounters.planner.offsetX')"
          :min="0"
          :max="99"
        />
        <RangeField
          v-model="form.grid.offsetY"
          :label="t('encounters.planner.offsetY')"
          :min="0"
          :max="99"
        />
        <div class="grid gap-4 md:grid-cols-2">
          <div>
            <p class="label mb-2">
              {{ t("encounters.planner.color") }}
            </p>
            <SegmentedControl
              v-model="form.grid.color"
              :options="colorOptions"
              :label="t('encounters.planner.color')"
            />
          </div>
          <ToggleSwitch
            v-model="form.grid.showGrid"
            :label="t('encounters.planner.showGrid')"
            :description="t('encounters.planner.showGridHint')"
            class="self-end"
          />
        </div>
        <RangeField
          v-model="form.grid.opacity"
          :label="t('encounters.planner.opacity')"
          :min="10"
          :max="100"
          :step="5"
        />
        <BaseButton
          icon="aktion-loeschen"
          size="sm"
          class="self-start"
          @click="form.hasGrid = false"
        >
          {{ t("encounters.planner.removeGrid") }}
        </BaseButton>
      </section>
    </template>
    <div
      v-else
      class="flex flex-col items-start gap-2"
    >
      <p class="text-ink-2">
        {{ t("encounters.planner.noGrid") }}
      </p>
      <BaseButton
        icon="ui-grid"
        @click="addGrid"
      >
        {{ t("encounters.planner.addGrid") }}
      </BaseButton>
    </div>
  </div>
</template>
