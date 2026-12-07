<script setup lang="ts">
/**
 * The atlas: the map of one place (its picture with role MAP, else an empty surface) with the
 * places inside it as pins. Game master and editors (`/k/<campaign>/welt/orte/atlas`) put places on
 * the map, drag them (or move a selected pin with the arrow keys) and take them off again; nothing is
 * stored until "Positionen speichern" sends every change in one action (a place somebody else moved
 * meanwhile refuses the whole batch). Players (`…/spiel/orte/atlas`) look at the maps of the places
 * shared with them. `?ort=<place>` opens that place's map; a pin with places inside opens its own.
 */
import { fromShortId, toRefSegment } from "@dnd/contracts";
import { useQueryClient } from "@tanstack/vue-query";
import { computed, reactive, ref, watch } from "vue";
import { useRoute } from "vue-router";

import BaseButton from "@/components/base/BaseButton.vue";
import FormField from "@/components/base/FormField.vue";
import Icon from "@/components/base/Icon.vue";
import IconButton from "@/components/base/IconButton.vue";
import SelectInput from "@/components/base/SelectInput.vue";
import Skeleton from "@/components/base/Skeleton.vue";
import SkeletonSwitch from "@/components/base/SkeletonSwitch.vue";
import type { Option } from "@/components/base/types";
import MiniMap from "@/components/canvas/MiniMap.vue";
import PanZoomCanvas from "@/components/canvas/PanZoomCanvas.vue";
import ZoomBar from "@/components/canvas/ZoomBar.vue";
import UnsavedChangesDialog from "@/components/content/UnsavedChangesDialog.vue";
import EmptyState from "@/components/page/EmptyState.vue";
import InfoNote from "@/components/page/InfoNote.vue";
import PageHeader from "@/components/page/PageHeader.vue";
import { errorMessageKey, isVersionConflict } from "@/core/api/errors";
import { campaignKey } from "@/core/api/queryClient";
import { campaignHomePath, useCurrentCampaign } from "@/core/campaign/campaign";
import { useCampaignQuery } from "@/core/campaign/campaignQuery";
import { useContentOpener } from "@/core/content/contentOpener";
import { useAppI18n } from "@/core/i18n";
import { useCan } from "@/core/permissions/useCan";
import { useLeaveGuard } from "@/core/ui/leaveGuard";
import { useToast } from "@/core/ui/toast";
import CampaignReadOnlyNote from "@/modules/campaigns/components/CampaignReadOnlyNote.vue";
import MediaImage from "@/modules/media/components/MediaImage.vue";
import { assetCoversQuery } from "@/modules/media/queries";

import { type LocationListItem, saveLocationPositions } from "../api";
import LocationPin from "../components/LocationPin.vue";
import LocationsTabs from "../components/LocationsTabs.vue";
import {
  clampPoint,
  mapContextOf,
  placesInside,
  type Point,
  pointOf,
  type PositionDraft,
  positionChangesOf,
  storedPositionsOf,
} from "../mapEditing";
import { LOCATION_TYPE_LOOK, toTree } from "../model";
import { locationPositionsQuery, locationsQuery } from "../queries";

const { t } = useAppI18n();
const toast = useToast();
const route = useRoute();
const queryClient = useQueryClient();
const opener = useContentOpener();
const { can } = useCan();
const { campaign, campaignId } = useCurrentCampaign();

const player = computed(() => route.meta.area === "player");
const movable = computed(() => !player.value && !campaign.value?.readOnly && can("locations.update"));

const places = useCampaignQuery(campaignId, (id) => locationsQuery(id));
const positions = useCampaignQuery(campaignId, (id) => locationPositionsQuery(id, "ATLAS"));
const all = computed<LocationListItem[]>(() => places.data.value ?? []);
const collator = new Intl.Collator(undefined, { sensitivity: "base", numeric: true });

/** The place whose map is open; chosen here (not in the address, so switching keeps unsaved pins). */
const chosen = ref<string | null>(shortIdOf(route.query.ort));
function shortIdOf(value: unknown): string | null {
  if (typeof value !== "string") return null;
  try {
    return fromShortId(value.split("-")[0] ?? "");
  } catch {
    // A damaged address opens the first map instead, like an unknown place.
    return null;
  }
}
const context = computed(() => mapContextOf(all.value, chosen.value));
const inside = computed(() => (context.value ? placesInside(all.value, context.value.id, collator.compare) : []));
const parentOfContext = computed(() => all.value.find((place) => place.id === context.value?.parentId) ?? null);

/** Places with places inside, in tree order: the maps there are to open. */
const mapOptions = computed<Option<string>[]>(() =>
  toTree(all.value, collator.compare)
    .filter((row) => all.value.some((place) => place.parentId === row.id))
    .map((row) => ({ value: row.id, label: `${"\u2003".repeat(row.depth)}${row.name}` })),
);
const mapChoice = computed({
  get: () => context.value?.id ?? "",
  set: (id: string) => open(id),
});

function open(id: string): void {
  chosen.value = id;
  selected.value = null;
}

const maps = useCampaignQuery(
  campaignId,
  (id) => assetCoversQuery(id, context.value ? [context.value.assetId] : [], "MAP"),
  () => context.value !== null,
);
const map = computed(() => (context.value ? (maps.data.value?.get(context.value.assetId) ?? null) : null));

/** The world takes the proportions of the map's picture; an empty surface is 3:2. */
const WIDTH = 1600;
const height = ref(Math.round(WIDTH / 1.5));
watch(
  () => map.value?.mediaId,
  () => (height.value = Math.round(WIDTH / 1.5)),
);
function onMapLoaded(size: { width: number; height: number }): void {
  height.value = Math.round((WIDTH * size.height) / size.width);
}

const stored = computed(() => storedPositionsOf(positions.data.value));
const draft: PositionDraft = reactive(new Map());
const changes = computed(() => positionChangesOf(stored.value, draft));
const pointFor = (id: string) => pointOf(stored.value, draft, id);
const pins = computed(() =>
  inside.value.flatMap((place) => {
    const point = pointFor(place.id);
    return point ? [{ place, point, changed: draft.has(place.id) && changes.value.some((item) => item.locationId === place.id) }] : [];
  }),
);

const selected = ref<string | null>(null);
const selectedPlace = computed(() => inside.value.find((place) => place.id === selected.value) ?? null);
const surface = ref<InstanceType<typeof PanZoomCanvas> | null>(null);

function moveBy(id: string, dx: number, dy: number): void {
  const point = pointFor(id);
  if (point) draft.set(id, clampPoint({ x: point.x + dx / WIDTH, y: point.y + dy / height.value }));
}

function nudge(id: string, dx: number, dy: number): void {
  const k = surface.value?.view.k ?? 1;
  moveBy(id, dx / k, dy / k);
}

/** Puts a place in the middle of what is on screen; from there it is dragged. */
function putOnMap(place: LocationListItem): void {
  const canvas = surface.value;
  const middle: Point = canvas
    ? { x: (canvas.size.width / 2 - canvas.view.x) / canvas.view.k / WIDTH, y: (canvas.size.height / 2 - canvas.view.y) / canvas.view.k / height.value }
    : { x: 0.5, y: 0.5 };
  draft.set(place.id, clampPoint(middle));
  selected.value = place.id;
}

function takeOff(place: LocationListItem): void {
  draft.set(place.id, null);
  if (selected.value === place.id) selected.value = null;
}

const opensMap = (place: LocationListItem) => all.value.some((other) => other.parentId === place.id);
const look = (place: LocationListItem) => LOCATION_TYPE_LOOK[place.type];
const view = (place: LocationListItem) => opener.open({ id: place.assetId, assetType: "LOCATION" });

const busy = ref(false);
const failure = ref("");
const conflict = ref(false);

async function save(): Promise<void> {
  if (!campaignId.value || changes.value.length === 0) return;
  busy.value = true;
  failure.value = "";
  conflict.value = false;
  try {
    await saveLocationPositions(campaignId.value, { view: "ATLAS", positions: changes.value });
    draft.clear();
    toast.show(t("locations.map.saved"));
  } catch (error) {
    conflict.value = isVersionConflict(error);
    failure.value = conflict.value ? t("locations.map.conflict") : t(errorMessageKey(error));
  } finally {
    busy.value = false;
    await queryClient.invalidateQueries({ queryKey: campaignKey(campaignId.value, "locations", "positions") });
  }
}

function discard(): void {
  draft.clear();
  failure.value = "";
  conflict.value = false;
}

const leaveGuard = useLeaveGuard(() => changes.value.length > 0);

const editMapTo = computed(() =>
  context.value && can("locations.update") && !player.value
    ? {
        name: "campaign-locations-edit",
        params: { campaign: route.params.campaign, location: toRefSegment(context.value.id) },
        query: { abschnitt: "bild", zurueck: "atlas" },
      }
    : null,
);

const breadcrumb = computed(() => [
  { label: campaign.value?.name ?? "", to: campaign.value ? campaignHomePath(campaign.value) : "/dashboard" },
  { label: t("locations.title"), to: { name: player.value ? "player-locations" : "campaign-locations", params: { campaign: route.params.campaign } } },
  { label: t("locations.tabs.atlas") },
]);
</script>

<template>
  <PageHeader
    :title="t('locations.title')"
    icon="nav-orte"
    :subtitle="player ? t('locations.map.playerSubtitle') : t('locations.map.subtitle')"
    :breadcrumb="breadcrumb"
  />
  <LocationsTabs />
  <CampaignReadOnlyNote
    v-if="!player"
    class="mb-4"
  />

  <div class="@container">
    <SkeletonSwitch :loading="places.isPending.value || positions.isPending.value">
      <template #skeleton>
        <div class="grid gap-4 @4xl:grid-cols-[minmax(0,1fr)_20rem]">
          <Skeleton
            shape="block"
            class="h-[min(70vh,45rem)]"
          />
          <Skeleton :lines="6" />
        </div>
      </template>

      <EmptyState
        v-if="!context"
        icon="nav-orte"
        :text="player ? t('locations.map.emptyPlayer') : t('locations.map.empty')"
      />
      <div
        v-else
        class="grid gap-4 @4xl:grid-cols-[minmax(0,1fr)_20rem]"
      >
        <div class="flex min-w-0 flex-col gap-3">
          <PanZoomCanvas
            ref="surface"
            :world-width="WIDTH"
            :world-height="height"
            :grid="!map"
            page-scroll
            class="h-[min(70vh,45rem)] w-full rounded-card border border-gold bg-parchment-sunk"
            :aria-label="t('locations.map.label', { name: context.name })"
            role="region"
          >
            <template #default="{ zoom }">
              <MediaImage
                v-if="map && campaignId"
                :campaign-id="campaignId"
                :media-id="map.mediaId"
                :alt="map.altText ?? ''"
                variant="display"
                class="pointer-events-none absolute inset-0 size-full"
                @loaded="onMapLoaded"
              />
              <div
                v-else
                class="absolute inset-0 rounded-card border border-dashed border-gold/60"
                aria-hidden="true"
              />
              <LocationPin
                v-for="pin in pins"
                :key="pin.place.id"
                :x="pin.point.x * WIDTH"
                :y="pin.point.y * height"
                :zoom="zoom"
                :name="pin.place.name"
                :icon="look(pin.place).icon"
                :selected="selected === pin.place.id"
                :movable="movable"
                :changed="pin.changed"
                @select="selected = selected === pin.place.id ? null : pin.place.id"
                @drag="(dx, dy) => moveBy(pin.place.id, dx, dy)"
                @nudge="(dx, dy) => nudge(pin.place.id, dx, dy)"
              />
            </template>
            <template #overlay>
              <div
                v-if="selectedPlace"
                class="absolute top-3 left-3 flex max-w-[calc(100%-1.5rem)] flex-col gap-2 rounded-card border border-line bg-parchment-card p-3 shadow-soft sm:max-w-80"
                data-no-pan
              >
                <div class="flex items-start gap-2">
                  <Icon
                    :name="look(selectedPlace).icon"
                    :size="20"
                    class="mt-0.5 shrink-0 text-brand"
                  />
                  <div class="min-w-0 flex-1">
                    <p class="font-heading text-heading">
                      {{ selectedPlace.name }}
                    </p>
                    <p class="text-ink-2">
                      {{ t(`locations.types.${selectedPlace.type}`) }}
                    </p>
                  </div>
                  <IconButton
                    icon="aktion-schliessen"
                    :label="t('locations.map.deselect')"
                    size="sm"
                    @click="selected = null"
                  />
                </div>
                <p
                  v-if="selectedPlace.summary"
                  class="text-ink-2"
                >
                  {{ selectedPlace.summary }}
                </p>
                <div class="flex flex-wrap gap-2">
                  <BaseButton
                    size="sm"
                    icon="aktion-ansehen"
                    @click="view(selectedPlace)"
                  >
                    {{ t("locations.map.view") }}
                  </BaseButton>
                  <BaseButton
                    v-if="opensMap(selectedPlace)"
                    size="sm"
                    icon="ui-map"
                    @click="open(selectedPlace.id)"
                  >
                    {{ t("locations.map.openMap") }}
                  </BaseButton>
                  <BaseButton
                    v-if="movable"
                    size="sm"
                    variant="ghost"
                    icon="ui-minus"
                    @click="takeOff(selectedPlace)"
                  >
                    {{ t("locations.map.takeOff") }}
                  </BaseButton>
                </div>
              </div>
              <ZoomBar
                :target="surface"
                class="absolute bottom-3 left-3"
              />
              <MiniMap
                :target="surface"
                :world-width="WIDTH"
                :world-height="height"
                :points="pins.map((pin) => pin.point)"
                class="absolute right-3 bottom-3 hidden md:block"
              >
                <MediaImage
                  v-if="map && campaignId"
                  :campaign-id="campaignId"
                  :media-id="map.mediaId"
                  alt=""
                  variant="thumbnail"
                  class="size-full"
                />
              </MiniMap>
            </template>
          </PanZoomCanvas>
          <p
            v-if="movable"
            class="text-ink-3"
          >
            {{ t("locations.map.moveHint") }}
          </p>
          <InfoNote
            v-if="failure"
            tone="danger"
            announce
          >
            {{ failure }}
          </InfoNote>
          <div
            v-if="movable && (changes.length > 0 || failure)"
            class="flex flex-wrap items-center justify-end gap-2"
          >
            <span class="mr-auto text-ink-2">{{ t("locations.map.unsaved", changes.length, { count: changes.length }) }}</span>
            <BaseButton
              variant="ghost"
              :disabled="busy"
              @click="discard"
            >
              {{ t("locations.map.discard") }}
            </BaseButton>
            <BaseButton
              variant="primary"
              icon="aktion-speichern"
              :loading="busy"
              :disabled="changes.length === 0"
              @click="save"
            >
              {{ t("locations.map.save") }}
            </BaseButton>
          </div>
        </div>

        <aside class="flex flex-col gap-4">
          <FormField
            v-slot="f"
            :label="t('locations.map.choose')"
          >
            <div class="flex gap-2">
              <SelectInput
                :id="f.id"
                v-model="mapChoice"
                :options="mapOptions.length > 0 ? mapOptions : [{ value: context.id, label: context.name }]"
                class="min-w-0 flex-1"
              />
              <IconButton
                v-if="parentOfContext"
                icon="ui-chevron-up"
                :label="t('locations.map.up', { name: parentOfContext.name })"
                @click="open(parentOfContext.id)"
              />
            </div>
          </FormField>

          <InfoNote v-if="!map && !maps.isPending.value">
            {{ player ? t("locations.map.noMapPlayer") : t("locations.map.noMap") }}
            <RouterLink
              v-if="editMapTo && !campaign?.readOnly"
              :to="editMapTo"
              class="name-link"
            >
              {{ t("locations.map.addMap") }}
            </RouterLink>
          </InfoNote>

          <section>
            <h2 class="mb-2 font-heading text-heading">
              {{ t("locations.map.inside", { name: context.name }) }}
            </h2>
            <p
              v-if="inside.length === 0"
              class="text-ink-2"
            >
              {{ t("locations.map.nothingInside") }}
            </p>
            <ul
              v-else
              class="flex flex-col divide-y divide-line rounded-card border border-line bg-parchment-card"
            >
              <li
                v-for="place in inside"
                :key="place.id"
                class="flex items-center gap-2 px-3 py-2"
                :class="selected === place.id && 'bg-primary-soft'"
              >
                <Icon
                  :name="look(place).icon"
                  :size="20"
                  class="shrink-0 text-brand"
                />
                <button
                  type="button"
                  class="min-w-0 flex-1 truncate text-left name-link"
                  :disabled="!pointFor(place.id)"
                  @click="selected = place.id"
                >
                  {{ place.name }}
                </button>
                <span
                  v-if="!pointFor(place.id) && !movable"
                  class="text-ink-3"
                >{{ t("locations.map.notPlaced") }}</span>
                <BaseButton
                  v-if="!pointFor(place.id) && movable"
                  size="sm"
                  icon="ui-pin"
                  @click="putOnMap(place)"
                >
                  {{ t("locations.map.put") }}
                </BaseButton>
                <IconButton
                  v-if="opensMap(place)"
                  icon="ui-map"
                  size="sm"
                  :label="t('locations.map.openMapOf', { name: place.name })"
                  @click="open(place.id)"
                />
              </li>
            </ul>
          </section>
        </aside>
      </div>
    </SkeletonSwitch>
  </div>

  <UnsavedChangesDialog :guard="leaveGuard" />
</template>
