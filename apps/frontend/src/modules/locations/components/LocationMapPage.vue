<script setup lang="ts">
/**
 * The places of one place drawn on a surface; the same page for both views:
 *
 * - Atlas (`ATLAS`): the map of one place (its picture with role MAP, else an empty surface, the
 *   world in the picture's proportions) with the places inside it as pins and the place's own
 *   numbered markers (content it stands for, a label, a note). Any place can be opened, also one
 *   without places inside (a room with its markers). Players read the maps of the places shared with
 *   them and the markers shown with them.
 * - Board (`BOARD`, game master and editors only): a fixed planning surface with a grid where the
 *   places inside one place (or the places at the top) lie as cards beside each other; the map of
 *   the place can be shown faintly below.
 *
 * Game master and editors put places on the surface, drag them (or move the selected one with the
 * arrow keys) and take them off again; nothing is stored until "Positionen speichern" sends every
 * change in one action (a place somebody else moved meanwhile refuses the whole batch). Markers are
 * their own small content: added and changed in a dialog, moved and stored right away. `?ort=<place>`
 * opens that place; a place with places inside opens its own. The choice stays on the page, not in
 * the address, so switching keeps unsaved changes.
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
import ToggleSwitch from "@/components/base/ToggleSwitch.vue";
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
import { useContentReferences } from "@/core/content/references";
import { useAppI18n } from "@/core/i18n";
import { useCan } from "@/core/permissions/useCan";
import { useLeaveGuard } from "@/core/ui/leaveGuard";
import { useToast } from "@/core/ui/toast";
import CampaignReadOnlyNote from "@/modules/campaigns/components/CampaignReadOnlyNote.vue";
import MediaImage from "@/modules/media/components/MediaImage.vue";
import { assetCoversQuery } from "@/modules/media/queries";

import {
  type FullLocationMarker,
  type LocationListItem,
  type LocationMapView,
  type LocationMarker as Marker,
  saveLocationPositions,
  updateLocationMarker,
} from "../api";
import {
  BOARD_CARD,
  BOARD_WORLD,
  clampCard,
  clampPoint,
  type DraftBases,
  mapContextOf,
  placesInside,
  type Point,
  pointOf,
  type PositionDraft,
  positionChangesOf,
  setDraftPoint,
  storedPositionsOf,
} from "../mapEditing";
import { LOCATION_TYPE_LOOK, toTree } from "../model";
import { locationMarkersQuery, locationPositionsQuery, locationsQuery } from "../queries";
import LocationBoardCard from "./LocationBoardCard.vue";
import LocationMarker from "./LocationMarker.vue";
import LocationMarkerDialog from "./LocationMarkerDialog.vue";
import LocationPin from "./LocationPin.vue";
import LocationsTabs from "./LocationsTabs.vue";

const props = defineProps<{ view: LocationMapView }>();

const { t } = useAppI18n();
const toast = useToast();
const route = useRoute();
const queryClient = useQueryClient();
const opener = useContentOpener();
const { can } = useCan();
const { campaign, campaignId } = useCurrentCampaign();

const board = computed(() => props.view === "BOARD");
const player = computed(() => route.meta.area === "player");
const movable = computed(() => !player.value && !campaign.value?.readOnly && can("locations.update"));

const places = useCampaignQuery(campaignId, (id) => locationsQuery(id));
const positions = useCampaignQuery(campaignId, (id) => locationPositionsQuery(id, props.view));
const all = computed<LocationListItem[]>(() => places.data.value ?? []);
const collator = new Intl.Collator(undefined, { sensitivity: "base", numeric: true });

/** The board of the places at the top (they lie beside each other there, but on no map). */
const TOP = "top";
const chosen = ref<string | null>(shortIdOf(route.query.ort) ?? (board.value ? TOP : null));
function shortIdOf(value: unknown): string | null {
  if (typeof value !== "string") return null;
  try {
    return fromShortId(value.split("-")[0] ?? "");
  } catch {
    // A damaged address opens the first map instead, like an unknown place.
    return null;
  }
}
const context = computed(() => (chosen.value === TOP ? null : mapContextOf(all.value, chosen.value)));
const contextName = computed(() => context.value?.name ?? t("locations.map.top"));
const inside = computed(() =>
  context.value ? placesInside(all.value, context.value.id, collator.compare) : board.value ? placesInside(all.value, null, collator.compare) : [],
);
const parentOfContext = computed(() => all.value.find((place) => place.id === context.value?.parentId) ?? null);
const empty = computed(() => (board.value ? all.value.length === 0 : context.value === null));

/** In tree order: every place's map (markers need no places inside), the boards of places with places inside. */
const surfaceOptions = computed<Option<string>[]>(() => [
  ...(board.value ? [{ value: TOP, label: t("locations.map.top") }] : []),
  ...toTree(all.value, collator.compare)
    .filter((row) => !board.value || all.value.some((place) => place.parentId === row.id))
    .map((row) => ({ value: row.id, label: `${" ".repeat(row.depth + (board.value ? 1 : 0))}${row.name}` })),
]);
const choice = computed({
  get: () => context.value?.id ?? TOP,
  set: (id: string) => open(id),
});

function open(id: string): void {
  chosen.value = id;
  selected.value = null;
  selectedMarker.value = null;
}

function up(): void {
  open(parentOfContext.value?.id ?? TOP);
}
const canGoUp = computed(() => parentOfContext.value !== null || (board.value && context.value !== null));
const upName = computed(() => parentOfContext.value?.name ?? t("locations.map.top"));

const maps = useCampaignQuery(
  campaignId,
  (id) => assetCoversQuery(id, context.value ? [context.value.assetId] : [], "MAP"),
  () => context.value !== null,
);
const map = computed(() => (context.value ? (maps.data.value?.get(context.value.assetId) ?? null) : null));
/** On the board the map is only a faint underlay, shown on request. */
const underlay = ref(false);
const shownMap = computed(() => (board.value && !underlay.value ? null : map.value));

/** The atlas takes the proportions of the map's picture (an empty surface is 3:2); the board is fixed. */
const WIDTH = BOARD_WORLD.width;
const pictureHeight = ref(Math.round(WIDTH / 1.5));
const height = computed(() => (board.value ? BOARD_WORLD.height : pictureHeight.value));
watch(
  () => map.value?.mediaId,
  () => (pictureHeight.value = Math.round(WIDTH / 1.5)),
);
function onMapLoaded(size: { width: number; height: number }): void {
  pictureHeight.value = Math.round((WIDTH * size.height) / size.width);
}

const stored = computed(() => storedPositionsOf(positions.data.value));
const draft: PositionDraft = reactive(new Map());
const bases: DraftBases = reactive(new Map());
const changes = computed(() => positionChangesOf(stored.value, draft, bases));
const setPoint = (id: string, point: Point | null) => setDraftPoint(stored.value, draft, bases, id, point);
const changedIds = computed(() => new Set(changes.value.map((item) => item.locationId)));
const pointFor = (id: string) => pointOf(stored.value, draft, id);
const clamp = (point: Point) => (board.value ? clampCard(point) : clampPoint(point));
const shown = computed(() =>
  inside.value.flatMap((place) => {
    const point = pointFor(place.id);
    return point ? [{ place, point, changed: changedIds.value.has(place.id) }] : [];
  }),
);
/** Where the overview shows a place: the pin's tip, a card's middle. */
const overviewPoints = computed(() =>
  shown.value.map(({ point }) =>
    board.value
      ? { x: point.x + BOARD_CARD.width / WIDTH / 2, y: point.y + BOARD_CARD.height / height.value / 2 }
      : point,
  ),
);

const selected = ref<string | null>(null);
const selectedPlace = computed(() => inside.value.find((place) => place.id === selected.value) ?? null);
const surface = ref<InstanceType<typeof PanZoomCanvas> | null>(null);

function moveBy(id: string, dx: number, dy: number): void {
  const point = pointFor(id);
  if (point) setPoint(id, clamp({ x: point.x + dx / WIDTH, y: point.y + dy / height.value }));
}

function nudge(id: string, dx: number, dy: number): void {
  const k = surface.value?.view.k ?? 1;
  moveBy(id, dx / k, dy / k);
}

/** Puts a place in the middle of what is on screen; from there it is dragged. */
function put(place: LocationListItem): void {
  const middle = middleOfView();
  const corner = board.value
    ? { x: middle.x - BOARD_CARD.width / WIDTH / 2, y: middle.y - BOARD_CARD.height / height.value / 2 }
    : middle;
  setPoint(place.id, clamp(corner));
  selected.value = place.id;
}

function takeOff(place: LocationListItem): void {
  setPoint(place.id, null);
  if (selected.value === place.id) selected.value = null;
}

const countInside = (place: LocationListItem) => all.value.filter((other) => other.parentId === place.id).length;
const look = (place: LocationListItem) => LOCATION_TYPE_LOOK[place.type];
const viewPlace = (place: LocationListItem) => opener.open({ id: place.assetId, assetType: "LOCATION" });
const select = (id: string) => {
  selected.value = selected.value === id ? null : id;
  selectedMarker.value = null;
};

/* Markers of the open place (atlas only). Each is stored on its own as soon as it was moved. */
const markersQuery = useCampaignQuery(
  campaignId,
  (id) => locationMarkersQuery(id, context.value?.id ?? ""),
  () => !board.value && context.value !== null,
);
const markers = computed<Marker[]>(() => (board.value ? [] : (markersQuery.data.value ?? [])));
/** Where a marker being moved is now, until its new point is stored. */
const markerMoves: Map<string, Point> = reactive(new Map());
const markerPoint = (marker: Marker): Point => markerMoves.get(marker.id) ?? { x: marker.x, y: marker.y };
const selectedMarker = ref<string | null>(null);
const shownMarker = computed(() => markers.value.find((marker) => marker.id === selectedMarker.value) ?? null);
const references = useContentReferences(campaignId, () => markers.value.map((marker) => marker.targetAssetId));
const fullOf = (marker: Marker | null): FullLocationMarker | null => (marker?.view === "FULL" ? marker : null);

function selectMarker(id: string): void {
  selectedMarker.value = selectedMarker.value === id ? null : id;
  selected.value = null;
}

function moveMarker(marker: Marker, dx: number, dy: number): void {
  const point = markerPoint(marker);
  markerMoves.set(marker.id, clampPoint({ x: point.x + dx / WIDTH, y: point.y + dy / height.value }));
}

function nudgeMarker(marker: Marker, dx: number, dy: number): void {
  const k = surface.value?.view.k ?? 1;
  moveMarker(marker, dx / k, dy / k);
}

/**
 * Saves of one marker run one after the other: a move made while one is on its way is sent after it,
 * with the version that save answered, so quick arrow keys neither get lost nor conflict with
 * themselves. The point being moved stays shown until the marker is reloaded with what was stored.
 */
const markerSaves = new Map<string, { again: boolean }>();

async function storeMarker(marker: Marker): Promise<void> {
  const running = markerSaves.get(marker.id);
  if (running) {
    running.again = true;
    return;
  }
  const location = context.value;
  const id = campaignId.value;
  if (!markerMoves.has(marker.id) || !id || !location) return;
  const state = { again: true };
  markerSaves.set(marker.id, state);
  let version = marker.version;
  let stored: Point | null = null;
  try {
    while (state.again) {
      state.again = false;
      const point = markerMoves.get(marker.id);
      if (!point || (stored && point.x === stored.x && point.y === stored.y)) break;
      const saved = await updateLocationMarker(id, location.id, marker.id, { x: point.x, y: point.y, expectedVersion: version });
      version = saved.version;
      stored = point;
    }
  } catch (error) {
    toast.show(isVersionConflict(error) ? t("locations.markers.moveConflict") : t(errorMessageKey(error)), { tone: "danger" });
    stored = null;
  } finally {
    await queryClient.invalidateQueries({ queryKey: campaignKey(id, "locations", "markers", location.id) });
    markerSaves.delete(marker.id);
    const now = markerMoves.get(marker.id);
    // A refused save snaps back to what is stored; a move after the last save is sent on.
    if (!stored || (now && now.x === stored.x && now.y === stored.y)) markerMoves.delete(marker.id);
    else if (now) void storeMarker(markers.value.find((item) => item.id === marker.id) ?? marker);
  }
}

const markerDialog = ref(false);
/**
 * The marker in the dialog, read from the markers as they are reloaded (so the form follows newer
 * values and saves with the newest version); the last one seen while it is gone meanwhile.
 */
const markerToEditId = ref<string | null>(null);
const markerSeen = ref<FullLocationMarker | null>(null);
const markerToEdit = computed<FullLocationMarker | null>(() => {
  if (markerToEditId.value === null) return null;
  return fullOf(markers.value.find((marker) => marker.id === markerToEditId.value) ?? null) ?? markerSeen.value;
});
const newMarkerAt = ref<Point>({ x: 0.5, y: 0.5 });

function middleOfView(): Point {
  const canvas = surface.value;
  return canvas
    ? clampPoint({ x: (canvas.size.width / 2 - canvas.view.x) / canvas.view.k / WIDTH, y: (canvas.size.height / 2 - canvas.view.y) / canvas.view.k / height.value })
    : { x: 0.5, y: 0.5 };
}

function addMarker(): void {
  markerToEditId.value = null;
  markerSeen.value = null;
  newMarkerAt.value = middleOfView();
  markerDialog.value = true;
}

function editMarker(marker: Marker): void {
  markerSeen.value = fullOf(marker);
  markerToEditId.value = markerSeen.value?.id ?? null;
  markerDialog.value = markerSeen.value !== null;
}

const busy = ref(false);
const failure = ref("");

async function save(): Promise<void> {
  if (!campaignId.value || changes.value.length === 0) return;
  busy.value = true;
  failure.value = "";
  try {
    await saveLocationPositions(campaignId.value, { view: props.view, positions: changes.value });
    // The stored places first, then the draft goes: else the pins jump back until the reload arrives.
    await queryClient.invalidateQueries({ queryKey: campaignKey(campaignId.value, "locations", "positions") });
    draft.clear();
    bases.clear();
    toast.show(t("locations.map.saved"));
  } catch (error) {
    // After a conflict, saving again is meant to overwrite (the text says so): the draft rebases
    // on the versions reloaded below.
    if (isVersionConflict(error)) bases.clear();
    failure.value = isVersionConflict(error) ? t("locations.map.conflict") : t(errorMessageKey(error));
  } finally {
    busy.value = false;
    await queryClient.invalidateQueries({ queryKey: campaignKey(campaignId.value, "locations", "positions") });
  }
}

function discard(): void {
  draft.clear();
  bases.clear();
  failure.value = "";
}

const leaveGuard = useLeaveGuard(() => changes.value.length > 0);

const editMapTo = computed(() =>
  context.value && can("locations.update") && !player.value && !campaign.value?.readOnly
    ? {
        name: "campaign-locations-edit",
        params: { campaign: route.params.campaign, location: toRefSegment(context.value.id) },
        query: { abschnitt: "bild", zurueck: board.value ? "board" : "atlas" },
      }
    : null,
);

const breadcrumb = computed(() => [
  { label: campaign.value?.name ?? "", to: campaign.value ? campaignHomePath(campaign.value) : "/dashboard" },
  { label: t("locations.title"), to: { name: player.value ? "player-locations" : "campaign-locations", params: { campaign: route.params.campaign } } },
  { label: board.value ? t("locations.tabs.board") : t("locations.tabs.atlas") },
]);
const subtitle = computed(() =>
  board.value ? t("locations.map.boardSubtitle") : player.value ? t("locations.map.playerSubtitle") : t("locations.map.subtitle"),
);
</script>

<template>
  <PageHeader
    :title="t('locations.title')"
    icon="nav-orte"
    :subtitle="subtitle"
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
        v-if="empty"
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
            :grid="board || !shownMap"
            page-scroll
            class="h-[min(70vh,45rem)] w-full rounded-card border border-gold bg-parchment-sunk"
            :aria-label="board ? t('locations.map.boardLabel', { name: contextName }) : t('locations.map.label', { name: contextName })"
            role="region"
          >
            <template #default="{ zoom }">
              <MediaImage
                v-if="shownMap && campaignId"
                :campaign-id="campaignId"
                :media-id="shownMap.mediaId"
                :alt="board ? '' : (shownMap.altText ?? '')"
                variant="display"
                class="pointer-events-none absolute inset-0 size-full"
                :class="board && 'opacity-45'"
                @loaded="onMapLoaded"
              />
              <div
                v-if="!shownMap || board"
                class="pointer-events-none absolute inset-0 rounded-card border border-dashed border-gold/60"
                aria-hidden="true"
              />
              <template v-if="board">
                <LocationBoardCard
                  v-for="item in shown"
                  :key="item.place.id"
                  :x="item.point.x * WIDTH"
                  :y="item.point.y * height"
                  :zoom="zoom"
                  :name="item.place.name"
                  :kind="t(`locations.types.${item.place.type}`)"
                  :icon="look(item.place).icon"
                  :inside="countInside(item.place)"
                  :selected="selected === item.place.id"
                  :movable="movable"
                  :changed="item.changed"
                  @select="select(item.place.id)"
                  @view="viewPlace(item.place)"
                  @open-board="open(item.place.id)"
                  @drag="(dx, dy) => moveBy(item.place.id, dx, dy)"
                  @nudge="(dx, dy) => nudge(item.place.id, dx, dy)"
                />
              </template>
              <template v-else>
                <LocationPin
                  v-for="item in shown"
                  :key="item.place.id"
                  :x="item.point.x * WIDTH"
                  :y="item.point.y * height"
                  :zoom="zoom"
                  :name="item.place.name"
                  :icon="look(item.place).icon"
                  :selected="selected === item.place.id"
                  :movable="movable"
                  :changed="item.changed"
                  @select="select(item.place.id)"
                  @drag="(dx, dy) => moveBy(item.place.id, dx, dy)"
                  @nudge="(dx, dy) => nudge(item.place.id, dx, dy)"
                />
                <LocationMarker
                  v-for="marker in markers"
                  :key="marker.id"
                  :x="markerPoint(marker).x * WIDTH"
                  :y="markerPoint(marker).y * height"
                  :zoom="zoom"
                  :number="marker.number"
                  :label="marker.label"
                  :show-label="marker.showLabel"
                  :gm-only="marker.view === 'FULL' && marker.visibility === 'GM_ONLY'"
                  :selected="selectedMarker === marker.id"
                  :movable="movable"
                  @select="selectMarker(marker.id)"
                  @drag="(dx, dy) => moveMarker(marker, dx, dy)"
                  @nudge="(dx, dy) => nudgeMarker(marker, dx, dy)"
                  @moved="storeMarker(marker)"
                />
              </template>
            </template>
            <template #overlay>
              <div
                v-if="selectedPlace && !shownMarker && (!board || movable)"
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
                  v-if="selectedPlace.summary && !board"
                  class="text-ink-2"
                >
                  {{ selectedPlace.summary }}
                </p>
                <div class="flex flex-wrap gap-2">
                  <BaseButton
                    v-if="!board"
                    size="sm"
                    icon="aktion-ansehen"
                    @click="viewPlace(selectedPlace)"
                  >
                    {{ t("locations.map.view") }}
                  </BaseButton>
                  <BaseButton
                    v-if="!board && countInside(selectedPlace) > 0"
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
                    {{ board ? t("locations.map.takeOffBoard") : t("locations.map.takeOff") }}
                  </BaseButton>
                </div>
              </div>
              <div
                v-if="shownMarker"
                class="absolute top-3 left-3 flex max-w-[calc(100%-1.5rem)] flex-col gap-2 rounded-card border border-line bg-parchment-card p-3 shadow-soft sm:max-w-80"
                data-no-pan
              >
                <div class="flex items-start gap-2">
                  <span class="num flex size-7 shrink-0 items-center justify-center rounded-full bg-navy-950 font-bold text-parchment-card">{{ shownMarker.number }}</span>
                  <div class="min-w-0 flex-1">
                    <p class="font-heading text-heading">
                      {{ shownMarker.label }}
                    </p>
                    <p
                      v-if="fullOf(shownMarker)?.visibility === 'GM_ONLY'"
                      class="text-ink-2"
                    >
                      {{ t("locations.markers.visibility.GM_ONLY") }}
                    </p>
                  </div>
                  <IconButton
                    icon="aktion-schliessen"
                    :label="t('locations.map.deselect')"
                    size="sm"
                    @click="selectedMarker = null"
                  />
                </div>
                <p
                  v-if="shownMarker.targetAssetId"
                  class="text-ink-2"
                >
                  {{ t("locations.markers.standsFor") }}
                  <button
                    v-if="references.openerOf(shownMarker.targetAssetId)"
                    type="button"
                    class="name-link"
                    @click="references.openerOf(shownMarker.targetAssetId)?.()"
                  >
                    {{ references.nameOf(shownMarker.targetAssetId) }}
                  </button>
                  <span v-else>{{ references.nameOf(shownMarker.targetAssetId) }}</span>
                </p>
                <p
                  v-if="fullOf(shownMarker)?.gmNote"
                  class="whitespace-pre-line text-ink-2"
                >
                  {{ fullOf(shownMarker)?.gmNote }}
                </p>
                <div
                  v-if="movable"
                  class="flex flex-wrap gap-2"
                >
                  <BaseButton
                    size="sm"
                    icon="aktion-bearbeiten"
                    @click="editMarker(shownMarker)"
                  >
                    {{ t("locations.markers.edit") }}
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
                :points="overviewPoints"
                class="absolute right-3 bottom-3 hidden md:block"
              >
                <MediaImage
                  v-if="shownMap && campaignId"
                  :campaign-id="campaignId"
                  :media-id="shownMap.mediaId"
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
            {{ board ? t("locations.map.moveBoardHint") : t("locations.map.moveHint") }}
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
            :label="board ? t('locations.map.chooseBoard') : t('locations.map.choose')"
          >
            <div class="flex gap-2">
              <SelectInput
                :id="f.id"
                v-model="choice"
                :options="surfaceOptions.length > 0 ? surfaceOptions : [{ value: context?.id ?? TOP, label: contextName }]"
                class="min-w-0 flex-1"
              />
              <IconButton
                v-if="canGoUp"
                icon="ui-chevron-up"
                :label="t('locations.map.up', { name: upName })"
                @click="up"
              />
            </div>
          </FormField>

          <template v-if="context">
            <ToggleSwitch
              v-if="board && map"
              v-model="underlay"
              :label="t('locations.map.underlay')"
            />
            <InfoNote v-else-if="!map && !maps.isPending.value && !board">
              {{ player ? t("locations.map.noMapPlayer") : t("locations.map.noMap") }}
              <RouterLink
                v-if="editMapTo"
                :to="editMapTo"
                class="name-link"
              >
                {{ t("locations.map.addMap") }}
              </RouterLink>
            </InfoNote>
          </template>

          <section v-if="!board && context && (markers.length > 0 || movable)">
            <div class="mb-2 flex items-center justify-between gap-2">
              <h2 class="font-heading text-heading">
                {{ t("locations.markers.title") }}
              </h2>
              <BaseButton
                v-if="movable"
                size="sm"
                icon="aktion-hinzufuegen"
                @click="addMarker"
              >
                {{ t("locations.markers.add") }}
              </BaseButton>
            </div>
            <p
              v-if="markers.length === 0"
              class="text-ink-2"
            >
              {{ t("locations.markers.none") }}
            </p>
            <ul
              v-else
              class="flex flex-col divide-y divide-line rounded-card border border-line bg-parchment-card"
            >
              <li
                v-for="marker in markers"
                :key="marker.id"
                :class="selectedMarker === marker.id && 'bg-primary-soft'"
              >
                <button
                  type="button"
                  class="flex w-full items-center gap-3 px-3 py-2 text-left"
                  :aria-pressed="selectedMarker === marker.id"
                  @click="selectMarker(marker.id)"
                >
                  <span class="num flex size-7 shrink-0 items-center justify-center rounded-full bg-navy-950 font-bold text-parchment-card">{{ marker.number }}</span>
                  <span class="min-w-0 flex-1">
                    <span class="block truncate name-link">{{ marker.label }}</span>
                    <span
                      v-if="marker.targetAssetId || fullOf(marker)?.visibility === 'GM_ONLY'"
                      class="block truncate text-ink-3"
                    >{{ [marker.targetAssetId ? references.nameOf(marker.targetAssetId) : null, fullOf(marker)?.visibility === "GM_ONLY" ? t("locations.markers.visibility.GM_ONLY") : null].filter(Boolean).join(" · ") }}</span>
                  </span>
                </button>
              </li>
            </ul>
          </section>

          <section>
            <h2 class="mb-2 font-heading text-heading">
              {{ t("locations.map.inside", { name: contextName }) }}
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
                >{{ board ? t("locations.map.notOnBoard") : t("locations.map.notPlaced") }}</span>
                <BaseButton
                  v-if="!pointFor(place.id) && movable"
                  size="sm"
                  icon="ui-pin"
                  @click="put(place)"
                >
                  {{ board ? t("locations.map.putBoard") : t("locations.map.put") }}
                </BaseButton>
                <IconButton
                  v-if="countInside(place) > 0"
                  :icon="board ? 'orig-ebenen' : 'ui-map'"
                  size="sm"
                  :label="board ? t('locations.map.openBoardOf', { name: place.name }) : t('locations.map.openMapOf', { name: place.name })"
                  @click="open(place.id)"
                />
              </li>
            </ul>
          </section>
        </aside>
      </div>
    </SkeletonSwitch>
  </div>

  <LocationMarkerDialog
    v-if="campaignId && context && !board"
    v-model="markerDialog"
    :campaign-id="campaignId"
    :location-id="context.id"
    :marker="markerToEdit"
    :point="newMarkerAt"
    @created="(id) => (selectedMarker = id)"
  />
  <UnsavedChangesDialog :guard="leaveGuard" />
</template>
