<script setup lang="ts">
/**
 * The canvas pages of one storyline, game master and editors only: the board
 * (`…/storylines/:storyline/board`, the whole storyline) and the focus
 * (`…/storylines/:storyline/fokus?akt=<act>`, one act with the scenes its ways lead from and to).
 * Tabs switch between them, the acts above choose the act in focus. A scene opens as a dialog over
 * the canvas. Those who may change the storyline edit it there from tablet width on: they move
 * scenes (on the board also into another act's band, which moves the scene into that act), draw new
 * ways from a selected scene's "+", pull a way's arrow (or start) to another scene,
 * and change or remove a way in the side panel. All of it is one draft (marked on the canvas) until
 * "Änderungen speichern" sends it (the ways with the storyline's versions from when the draft began,
 * so somebody else's change in between is a 412 instead of being overwritten; then the places, the
 * last write wins) or "Zurücksetzen" drops it. What fails stays in the draft. Leaving with a draft
 * asks first, choosing another act of the focus keeps it.
 */
import { parseRefSegment } from "@dnd/contracts";
import { useQueryClient } from "@tanstack/vue-query";
import { computed, onBeforeUnmount, reactive, ref, watch } from "vue";
import { useRoute, useRouter } from "vue-router";

import Badge from "@/components/base/Badge.vue";
import BaseButton from "@/components/base/BaseButton.vue";
import ToggleSwitch from "@/components/base/ToggleSwitch.vue";
import Skeleton from "@/components/base/Skeleton.vue";
import SkeletonSwitch from "@/components/base/SkeletonSwitch.vue";
import ModalDialog from "@/components/content/ModalDialog.vue";
import UnsavedChangesDialog from "@/components/content/UnsavedChangesDialog.vue";
import EmptyState from "@/components/page/EmptyState.vue";
import InfoNote from "@/components/page/InfoNote.vue";
import PageHeader from "@/components/page/PageHeader.vue";
import TabNav, { type TabItem } from "@/components/page/TabNav.vue";
import { isVersionConflict } from "@/core/api/errors";
import { useErrorText } from "@/core/api/errorText";
import { campaignHomePath, useCurrentCampaign } from "@/core/campaign/campaign";
import { useCampaignQuery } from "@/core/campaign/campaignQuery";
import { useContentOpener } from "@/core/content/contentOpener";
import { useAppI18n } from "@/core/i18n";
import { logger } from "@/core/log";
import { useCan } from "@/core/permissions/useCan";
import { useLeaveGuard } from "@/core/ui/leaveGuard";
import { useToast } from "@/core/ui/toast";
import { campaignFlagsQuery } from "@/modules/campaign-state/queries";
import CampaignReadOnlyNote from "@/modules/campaigns/components/CampaignReadOnlyNote.vue";

import {
  getStorylineSection,
  saveStorylinePositions,
  type Storyline,
  type StorylineSectionSummary,
  updateStoryline,
  updateStorylineSection,
} from "../../api";
import { useActRooms } from "../../actRooms";
import type { CanvasTaps } from "../../canvasArrange";
import { connectionsBody, movedWay, newWay, type Way, wayChanges, wayProblem } from "../../canvasDraft";
import {
  activeSections,
  actKeyOf,
  arrangedPositions,
  type CanvasSelection,
  type CanvasView,
  canvasActKeys,
  LOOSE_ACT,
  type Point,
} from "../../canvasLayout";
import { useConditionReferences } from "../../conditions";
import { apiIssuesOf, RULE_CODES } from "../../editorShared";
import { ROUTE_COLOR_DOT, sectionLookOf } from "../../model";
import { editableStorylineQuery } from "../../queries";
import { canvasPageOf, storylinesRoutes } from "../../routes";
import ConditionEditorDialog from "../conditions/ConditionEditorDialog.vue";
import CanvasSidePanel from "./CanvasSidePanel.vue";
import StorylineCanvas from "./StorylineCanvas.vue";

const props = defineProps<{ view: CanvasView }>();

const { t } = useAppI18n();
const route = useRoute();
const router = useRouter();
const toast = useToast();
const queryClient = useQueryClient();
const opener = useContentOpener();
const errorText = useErrorText();
const { can } = useCan();
const { campaign, campaignId } = useCurrentCampaign();

const storylineId = computed(() => (typeof route.params.storyline === "string" ? parseRefSegment(route.params.storyline)?.id : undefined));
const query = useCampaignQuery(
  campaignId,
  (id) => editableStorylineQuery(id, storylineId.value ?? ""),
  () => !!storylineId.value,
);
const storyline = computed(() => (storylineId.value ? query.data.value : undefined));
/** The campaign's story flags, to name them in conditions. */
const flagsQuery = useCampaignQuery(campaignId, campaignFlagsQuery);
const flags = computed(() => flagsQuery.data.value ?? []);
const selection = ref<CanvasSelection>(null);
const routes = computed(() => storylinesRoutes(String(route.params.campaign), {}));

/** Scenes are dragged from tablet width on; on phones the canvas is for looking (touch pans it). */
const wide = window.matchMedia?.("(min-width: 768px)") ?? null;
const desktop = ref(wide?.matches ?? true);
const onWidth = (event: MediaQueryListEvent) => (desktop.value = event.matches);
wide?.addEventListener("change", onWidth);
onBeforeUnmount(() => wide?.removeEventListener("change", onWidth));

const mayMove = computed(
  () => !!storyline.value && storyline.value.status !== "ARCHIVED" && !campaign.value?.readOnly && can("storylines.update"),
);
/** While a save runs the canvas takes no changes: they would fall between what is sent and what is cleared. */
const saving = ref(false);
const editable = computed(() => mayMove.value && !saving.value);
const movable = computed(() => editable.value && desktop.value);

// Grid or free placement, remembered in this browser; the grid unless switched off (phones place by
// tapping the grid's places anyway).
const GRID_KEY = "questaria.storylines.canvasGrid";
function storedGrid(): boolean {
  try {
    return localStorage.getItem(GRID_KEY) !== "free";
  } catch (error) {
    // Without storage the grid holds, as for a first visit.
    logger.warn("Canvas grid choice could not be read", { error });
    return true;
  }
}
const grid = ref(storedGrid());
watch(grid, (value) => {
  try {
    localStorage.setItem(GRID_KEY, value ? "grid" : "free");
  } catch (error) {
    // The choice then lasts for this page only.
    logger.warn("Canvas grid choice could not be stored", { error });
  }
});

const actKeys = computed(() => (storyline.value ? canvasActKeys(storyline.value) : []));
/** The act in focus: the one in the address, else the first. */
const actKey = computed(() => {
  const wanted = typeof route.query.akt === "string" ? route.query.akt : null;
  return wanted && actKeys.value.includes(wanted) ? wanted : (actKeys.value[0] ?? null);
});
const actTitle = (key: string) =>
  key === LOOSE_ACT ? t("storylines.tree.noAct") : (storyline.value?.acts.find((act) => act.key === key)?.title ?? key);
const scenesIn = (key: string) => (storyline.value ? activeSections(storyline.value).filter((section) => actKeyOf(storyline.value!, section) === key).length : 0);

const pageAt = (name: string, akt?: string | null) => ({
  name,
  params: { campaign: route.params.campaign, storyline: route.params.storyline },
  query: akt ? { akt } : {},
});
const tabs = computed<TabItem[]>(() => [
  { id: "board", label: t("storylines.canvas.board"), icon: "orig-ebenen", to: pageAt("campaign-storylines-board") },
  { id: "focus", label: t("storylines.canvas.focus"), icon: "ui-crosshair", to: pageAt("campaign-storylines-focus", actKey.value) },
]);

const scenes = computed(() => (storyline.value ? activeSections(storyline.value) : []));
const ends = computed(() => scenes.value.filter((section) => section.kind === "END"));
const routeCount = (key: string) => storyline.value?.connections.filter((connection) => connection.routeKey === key).length ?? 0;

const breadcrumb = computed(() => [
  { label: campaign.value?.name ?? "", to: campaign.value ? campaignHomePath(campaign.value) : "/dashboard" },
  { label: t("storylines.title"), to: routes.value.list() },
  { label: storyline.value?.name ?? t("storylines.dialog.title"), to: storylineId.value ? routes.value.storyline(storylineId.value) : undefined },
  { label: props.view === "FOCUS" ? t("storylines.canvas.focus") : t("storylines.canvas.board") },
]);

function open(section: StorylineSectionSummary): void {
  opener.open({ id: section.assetId, assetType: "STORYLINE_SECTION" });
}

/** Moved scenes of this canvas, not stored yet; newer data from others lies below them. */
const draft = reactive(new Map<string, Point>());
/** The draft's moves that differ from what is stored. */
const changes = computed(() => {
  const stored = new Map((storyline.value?.positions[props.view] ?? []).map((position) => [position.sectionId, position]));
  const scenes = new Set((storyline.value ? activeSections(storyline.value) : []).map((section) => section.id));
  return [...draft]
    .filter(([sectionId, point]) => {
      const before = stored.get(sectionId);
      return scenes.has(sectionId) && (!before || before.x !== point.x || before.y !== point.y);
    })
    .map(([sectionId, point]) => ({ sectionId, x: point.x, y: point.y }));
});
const movedIds = computed(() => new Set(changes.value.map((change) => change.sectionId)));
/** Marked on the canvas: moved scenes and scenes changing act. */
const markedIds = computed(() => new Set([...movedIds.value, ...actChanges.value.map((change) => change.sectionId)]));
/** The ways of the draft (null: none changed) and the versions they were changed from. */
const draftWays = ref<Way[] | null>(null);
let draftBase: { version: number; assetVersion: number } | null = null;
/** The draft's ways without those to or from a scene archived meanwhile (only ways drawn here can). */
const draftWaysActive = computed<Way[] | null>(() => {
  if (!draftWays.value || !storyline.value) return draftWays.value;
  const active = new Set(activeSections(storyline.value).map((section) => section.id));
  return draftWays.value.filter((way) => active.has(way.fromSectionId) && active.has(way.toSectionId));
});
const ways = computed<Way[]>(() => draftWaysActive.value ?? storyline.value?.connections ?? []);
const wayDraft = computed(() =>
  draftWaysActive.value && storyline.value ? wayChanges(storyline.value.connections, draftWaysActive.value) : { changed: new Set<string>(), count: 0 },
);
// A way draft that is back to what is stored is no draft: newer ways of others show again.
watch(
  () => wayDraft.value.count,
  (count) => {
    if (count === 0 && draftWays.value && !saving.value) {
      draftWays.value = null;
      draftBase = null;
    }
  },
);
/** Scenes the draft moves into another act (null: into none), only those that differ from what is stored. */
const draftActs = reactive(new Map<string, string | null>());
const actChanges = computed(() => {
  // Scenes archived meanwhile leave the draft: they are no longer on the canvas to change.
  const active = new Map((storyline.value ? activeSections(storyline.value) : []).map((section) => [section.id, section]));
  return [...draftActs]
    .filter(([sectionId, actKey]) => active.has(sectionId) && (active.get(sectionId)?.actKey ?? null) !== actKey)
    .map(([sectionId, actKey]) => ({ sectionId, actKey }));
});
/** The bands that receive a scene by the draft, lit on the canvas. */
const changedActs = computed(() => new Set(actChanges.value.map((change) => change.actKey ?? LOOSE_ACT)));
const changeCount = computed(() => changes.value.length + wayDraft.value.count + actChanges.value.length);

/** The storyline as the canvas shows it: stored places and ways with the draft over them. */
/** Content that conditions of the draft name anew gets its name looked up. */
const draftReferences = useConditionReferences(
  campaignId,
  () => storyline.value?.references ?? [],
  () => (draftWays.value ?? []).map((way) => way.condition),
);
const shown = computed<Storyline | undefined>(() => {
  const current = storyline.value;
  if (!current || changeCount.value === 0) return current;
  const own = current.positions[props.view].filter((position) => !movedIds.value.has(position.sectionId));
  const acts = new Map(actChanges.value.map((change) => [change.sectionId, change.actKey]));
  const sections = current.sections.map((section) => (acts.has(section.id) ? { ...section, actKey: acts.get(section.id) ?? null } : section));
  return {
    ...current,
    sections,
    connections: ways.value,
    references: draftReferences.value,
    positions: { ...current.positions, [props.view]: [...own, ...changes.value] },
  };
});

function setWays(next: Way[]): void {
  const current = storyline.value;
  if (!current) return;
  if (!draftWays.value) draftBase = { version: current.version, assetVersion: current.assetVersion };
  draftWays.value = next;
}

/** Tells why a way can't run there; true when it can. */
function allowed(from: string, to: string, except?: string): boolean {
  const problem = storyline.value ? wayProblem(storyline.value, ways.value, from, to, except) : "inactive";
  if (!problem) return true;
  // i18n-dynamic: storylines.canvas.wayProblems.*
  toast.show(t(`storylines.canvas.wayProblems.${problem}`), { tone: "info" });
  return false;
}

function connect(from: string, to: string): void {
  if (!allowed(from, to)) return;
  const way = newWay(ways.value, from, to);
  setWays([...ways.value, way]);
  selection.value = { kind: "way", key: way.key };
}

function reconnect(key: string, from: string, to: string): void {
  if (!allowed(from, to, key)) return;
  setWays(ways.value.map((way) => (way.key === key ? movedWay(way, from, to) : way)));
}

function changeWay(key: string, patch: Partial<Pick<Way, "outcomeKeys" | "routeKey" | "note" | "condition">>): void {
  setWays(ways.value.map((way) => (way.key === key ? { ...way, ...patch } : way)));
}

/** The way whose condition is being written (`ConditionEditorDialog`), its result going into the draft. */
const conditionWayKey = ref<string | null>(null);
const conditionOpen = ref(false);
const conditionWay = computed(() => ways.value.find((way) => way.key === conditionWayKey.value) ?? null);
const conditionSubtitle = computed(() => {
  const way = conditionWay.value;
  const sections = storyline.value?.sections ?? [];
  const name = (id: string) => sections.find((section) => section.id === id)?.name ?? t("common.reference.unknown");
  return way ? t("storylines.conditionEditor.subtitle", { from: name(way.fromSectionId), to: name(way.toSectionId) }) : "";
});
function editCondition(key: string): void {
  conditionWayKey.value = key;
  conditionOpen.value = true;
}

function changeAct(sectionId: string, actKey: string | null): void {
  draftActs.set(sectionId, actKey);
}

function removeWay(key: string): void {
  setWays(ways.value.filter((way) => way.key !== key));
  selection.value = null;
}

function move(positions: { sectionId: string; x: number; y: number }[]): void {
  for (const position of positions) draft.set(position.sectionId, { x: position.x, y: position.y });
}

/** Extra room acts are given by hand (only on this canvas, for the tab). */
const actRooms = useActRooms(storylineId, () => props.view);

/** Moving a scene or drawing a way by tapping targets (phones, keyboard), started in the side panel. */
const taps = ref<CanvasTaps | null>(null);

function startTaps(next: CanvasTaps): void {
  taps.value = next;
}

/** Puts every scene of the view where the generated layout has it, act by act, into the draft. */
function arrange(): void {
  const current = shown.value;
  if (!current) return;
  move(arrangedPositions(current, props.view, actKey.value));
  actRooms.clear();
  toast.show(t("storylines.canvas.arranged"), { tone: "info" });
}

/** Ways changed by somebody else while the draft had its own: drop ours, or lay ours over theirs. */
const wayConflict = ref(false);

async function resolveWayConflict(keep: boolean): Promise<void> {
  const current = storyline.value;
  if (keep && current) draftBase = { version: current.version, assetVersion: current.assetVersion };
  else {
    draftWays.value = null;
    draftBase = null;
  }
  wayConflict.value = false;
  await save();
}

function discard(): void {
  draft.clear();
  draftActs.clear();
  draftWays.value = null;
  draftBase = null;
}

/** A refused save in words: the graph rule the API names, else the error's text. */
function refusal(error: unknown): string {
  const code = apiIssuesOf(error).find((issue) => (RULE_CODES as readonly string[]).includes(issue.code))?.code;
  // i18n-dynamic: storylines.editor.errors.*
  return code ? t(`storylines.editor.errors.${code}` as "storylines.editor.errors.rule") : errorText(error);
}

async function save(): Promise<void> {
  const id = campaignId.value;
  const current = storyline.value;
  if (!id || !current || changeCount.value === 0 || saving.value) return;
  const key = editableStorylineQuery(id, current.id).queryKey;
  saving.value = true;
  try {
    // Acts first, each scene with the versions it has now (only its act changes), then the ways,
    // then the places: places can't make anything wrong, the other way round they could be lost.
    for (const change of actChanges.value) {
      const section = await getStorylineSection(id, current.id, change.sectionId);
      await updateStorylineSection(id, current.id, change.sectionId, {
        actKey: change.actKey,
        expectedVersion: section.version,
        expectedAssetVersion: section.assetVersion,
      });
      draftActs.delete(change.sectionId);
    }
    if (actChanges.value.length === 0) draftActs.clear();
    await queryClient.invalidateQueries({ queryKey: key });
    if (draftWaysActive.value && wayDraft.value.count > 0 && draftBase) {
      try {
        const saved = await updateStoryline(id, current.id, {
          connections: connectionsBody(draftWaysActive.value),
          expectedVersion: draftBase.version,
          expectedAssetVersion: draftBase.assetVersion,
        });
        queryClient.setQueryData(key, (old: Storyline | undefined) => (old ? { ...old, ...saved } : old));
      } catch (error) {
        if (!isVersionConflict(error)) throw error;
        // Somebody changed the ways meanwhile: the person decides (reload or keep theirs).
        await queryClient.invalidateQueries({ queryKey: key });
        wayConflict.value = true;
        return;
      }
    }
    draftWays.value = null;
    draftBase = null;
    if (changes.value.length > 0) {
      const positions = await saveStorylinePositions(id, current.id, { view: props.view, positions: changes.value });
      queryClient.setQueryData(key, (old: Storyline | undefined) => (old ? { ...old, positions } : old));
    }
    draft.clear();
    toast.show(t("storylines.canvas.saved"));
  } catch (error) {
    // What wasn't stored stays in the draft; saving again sends it once more.
    toast.show(t("storylines.canvas.notSaved", { reason: refusal(error) }), { tone: "danger" });
  } finally {
    saving.value = false;
  }
}

/** Another act of the focus keeps the draft; anything else asks first. */
const leaveGuard = useLeaveGuard(() => changeCount.value > 0, {
  // Another act in focus and the scene editor over the canvas keep the draft.
  keepsInput: (to, from) => canvasPageOf(to.name) === canvasPageOf(from.name) && to.params.storyline === from.params.storyline,
});

/**
 * Scenes are added and edited in the editor over the canvas, so the draft stays: a new one goes into
 * the act given (the one in focus, else the selected band), and coming back it is selected.
 */
const selectedAct = computed(() => {
  const current = selection.value;
  if (current?.kind !== "act") return props.view === "FOCUS" ? actKey.value : null;
  return current.key;
});
function addScene(act: string | null): void {
  if (!storyline.value) return;
  const page = canvasPageOf(route.name);
  if (!page) return;
  const into = act === LOOSE_ACT ? null : act;
  void router.push(routes.value.canvasSection(page, storyline.value.id, { act: into, focusAct: props.view === "FOCUS" ? actKey.value : null }));
}
function editScene(section: StorylineSectionSummary): void {
  if (!storyline.value) return;
  const page = canvasPageOf(route.name);
  if (!page) return;
  void router.push(routes.value.canvasSection(page, storyline.value.id, { sectionId: section.id, focusAct: props.view === "FOCUS" ? actKey.value : null }));
}
watch(
  () => route.name,
  (name) => {
    const wanted = (window.history.state as { canvasSelect?: unknown } | null)?.canvasSelect;
    if (name === canvasPageOf(name) && typeof wanted === "string") selection.value = { kind: "scene", id: wanted };
  },
);
</script>

<template>
  <div class="flex flex-col px-4 pt-4 pb-6 md:px-6 md:pt-5">
    <PageHeader
      :title="storyline?.name ?? t('storylines.dialog.title')"
      icon="nav-storylines"
      :subtitle="view === 'FOCUS' ? t('storylines.canvas.focusSubtitle') : t('storylines.canvas.boardSubtitle')"
      :breadcrumb="breadcrumb"
    />
    <TabNav
      :tabs="tabs"
      :label="t('storylines.canvas.views')"
      class="mb-4"
    />
    <CampaignReadOnlyNote class="mb-4" />

    <SkeletonSwitch :loading="query.isPending.value">
      <template #skeleton>
        <Skeleton
          shape="block"
          class="h-[clamp(28rem,calc(100dvh-20rem),54rem)]"
        />
      </template>

      <EmptyState
        v-if="!storyline"
        icon="nav-storylines"
        :text="t('storylines.canvas.notFound')"
      />
      <template v-else>
        <nav
          v-if="actKeys.length > 0"
          :aria-label="t('storylines.canvas.acts')"
          class="mb-3 flex gap-2 overflow-x-auto pb-1"
        >
          <RouterLink
            v-for="key in actKeys"
            :key="key"
            :to="pageAt('campaign-storylines-focus', key)"
            class="flex min-h-12 min-w-40 shrink-0 flex-col justify-center rounded-control border px-3 py-1"
            :class="view === 'FOCUS' && key === actKey ? 'border-gold bg-warn-soft/60' : 'border-line bg-parchment-card hover:bg-parchment-sunk'"
            :aria-current="view === 'FOCUS' && key === actKey ? 'page' : undefined"
          >
            <span
              class="truncate"
              :class="view === 'FOCUS' && key === actKey ? 'font-semibold text-brand' : 'text-ink'"
            >{{ actTitle(key) }}</span>
            <span class="truncate text-sm text-ink-3">{{ t("storylines.contents.scenes", scenesIn(key), { count: scenesIn(key) }) }}</span>
          </RouterLink>
        </nav>

        <div
          v-if="storyline.routes.length > 0 || ends.length > 0"
          class="mb-3 flex flex-wrap items-center gap-2"
        >
          <template v-if="storyline.routes.length > 0">
            <span class="label">{{ t("storylines.canvas.routes") }}</span>
            <span
              v-for="entry in storyline.routes"
              :key="entry.key"
              class="inline-flex min-h-8 items-center gap-2 rounded-control border border-line bg-parchment-card px-2.5"
              :title="entry.description ?? undefined"
            >
              <span
                class="size-3 shrink-0 rounded-full"
                :class="ROUTE_COLOR_DOT[entry.color]"
                aria-hidden="true"
              />
              <span class="font-semibold text-heading">{{ entry.name }}</span>
              <span class="num text-sm text-ink-3">{{ t("storylines.contents.ways", routeCount(entry.key), { count: routeCount(entry.key) }) }}</span>
            </span>
          </template>
          <span
            v-if="ends.length > 0"
            class="inline-flex flex-wrap items-center gap-2 md:ml-auto"
          >
            <span class="label">{{ t("storylines.dialog.ends") }}</span>
            <Badge
              v-for="end in ends"
              :key="end.id"
              :tone="sectionLookOf(end).tone"
              :icon="sectionLookOf(end).icon"
            >
              {{ end.name }}
            </Badge>
          </span>
        </div>

        <EmptyState
          v-if="scenes.length === 0"
          icon="nav-storylines"
          :text="storyline.status === 'ARCHIVED' ? t('storylines.canvas.archived') : t('storylines.dialog.noScenes')"
        >
          <template
            v-if="mayMove"
            #action
          >
            <BaseButton
              variant="primary"
              icon="aktion-hinzufuegen"
              @click="addScene(view === 'FOCUS' ? actKey : null)"
            >
              {{ t("storylines.actions.addScene") }}
            </BaseButton>
          </template>
        </EmptyState>
        <div
          v-else
          class="grid gap-3 xl:grid-cols-[minmax(0,1fr)_22rem]"
        >
          <div class="h-[clamp(28rem,calc(100dvh-22rem),54rem)] overflow-hidden rounded-card border border-gold">
            <StorylineCanvas
              v-model:selection="selection"
              :storyline="shown ?? storyline"
              :view="view"
              :act-key="actKey ?? undefined"
              :movable="movable"
              :moved="markedIds"
              :flags="flags"
              :editable="movable"
              :changed-ways="wayDraft.changed"
              :changed-acts="changedActs"
              :taps="taps"
              :rooms="actRooms.rooms.value"
              :grid="grid"
              @open="open"
              @move="move"
              @connect="connect"
              @reconnect="reconnect"
              @change-act="changeAct"
              @taps-done="taps = null"
              @act-room="actRooms.set"
            />
          </div>
          <CanvasSidePanel
            v-model:selection="selection"
            :storyline="shown ?? storyline"
            :flags="flags"
            :editable="editable"
            :rooms="actRooms.rooms.value"
            class="xl:max-h-[clamp(28rem,calc(100dvh-22rem),54rem)] xl:overflow-y-auto"
            @open="open"
            @change-way="changeWay"
            @edit-condition="editCondition"
            @remove-way="removeWay"
            @reconnect="reconnect"
            @start-taps="startTaps"
            @act-room="actRooms.set"
            @add-scene="addScene"
            @edit-scene="editScene"
          />
        </div>
        <div
          v-if="scenes.length > 0"
          class="mt-2 flex flex-wrap items-center gap-2"
        >
          <p class="mr-auto text-sm text-ink-3">
            {{ movable ? (grid ? t("storylines.canvas.moveHintGrid") : t("storylines.canvas.moveHint")) : mayMove ? t("storylines.canvas.moveWide") : t("storylines.canvas.lookHint") }}
          </p>
          <ToggleSwitch
            v-if="movable"
            v-model="grid"
            switch-left
            :label="t('storylines.canvas.grid')"
          />
          <BaseButton
            v-if="mayMove"
            variant="ghost"
            icon="aktion-hinzufuegen"
            :disabled="saving"
            @click="addScene(selectedAct)"
          >
            {{ t("storylines.actions.addScene") }}
          </BaseButton>
          <BaseButton
            v-if="movable"
            variant="ghost"
            icon="ui-grid"
            :disabled="saving"
            @click="arrange"
          >
            {{ t("storylines.canvas.arrange") }}
          </BaseButton>
          <template v-if="mayMove && changeCount > 0">
            <span
              class="text-ink-2"
              role="status"
            >{{ t("storylines.canvas.unsaved", changeCount, { count: changeCount }) }}</span>
            <BaseButton
              variant="ghost"
              :disabled="saving"
              @click="discard"
            >
              {{ t("storylines.canvas.discard") }}
            </BaseButton>
            <BaseButton
              variant="primary"
              icon="aktion-speichern"
              :loading="saving"
              @click="save"
            >
              {{ t("storylines.canvas.save") }}
            </BaseButton>
          </template>
        </div>
        <InfoNote
          v-if="view === 'FOCUS' && scenes.length > 0 && actKey && scenesIn(actKey) === 0"
          class="mt-2"
        >
          {{ t("storylines.dialog.emptyAct") }}
        </InfoNote>
      </template>
    </SkeletonSwitch>
    <UnsavedChangesDialog :guard="leaveGuard" />
    <ModalDialog
      v-model="wayConflict"
      :title="t('storylines.canvas.wayConflict.title')"
      :busy="saving"
    >
      <p>{{ t("storylines.canvas.wayConflict.text") }}</p>
      <template #footer>
        <BaseButton
          :disabled="saving"
          @click="resolveWayConflict(false)"
        >
          {{ t("storylines.canvas.wayConflict.reload") }}
        </BaseButton>
        <BaseButton
          variant="primary"
          :loading="saving"
          @click="resolveWayConflict(true)"
        >
          {{ t("storylines.canvas.wayConflict.keep") }}
        </BaseButton>
      </template>
    </ModalDialog>
    <RouterView />
    <ConditionEditorDialog
      v-if="storyline && campaignId"
      v-model="conditionOpen"
      :campaign-id="campaignId"
      :storyline="shown ?? storyline"
      :condition="conditionWay?.condition ?? null"
      :subtitle="conditionSubtitle"
      @apply="conditionWayKey && changeWay(conditionWayKey, { condition: $event })"
    />
  </div>
</template>
