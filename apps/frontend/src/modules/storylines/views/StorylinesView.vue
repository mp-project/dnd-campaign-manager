<script setup lang="ts">
/**
 * The storylines of the campaign (`/k/<campaign>/abenteuer/storylines`, game master and editors
 * only) as a tree: each storyline with its acts and their scenes (start first, endings last; scenes
 * in no act below the acts). Storylines and acts open and close; a search keeps what it hits and
 * opens it. A storyline row opens its dialog (`…/:storyline`), a scene row the scene's
 * (`…/:storyline/szenen/:section`); storylines archive with their scenes and come back with them.
 * Game master and editors create storylines here and add, edit, archive, restore and delete scenes
 * from the menus (a scene a way still leads to or from stays until the way is gone).
 */
import { toRefSegment } from "@dnd/contracts";
import { useMutation, useQueryClient } from "@tanstack/vue-query";
import { computed, ref } from "vue";
import { useRoute } from "vue-router";

import Badge from "@/components/base/Badge.vue";
import BaseButton from "@/components/base/BaseButton.vue";
import DropdownMenu, { type DropdownItem } from "@/components/base/DropdownMenu.vue";
import Icon from "@/components/base/Icon.vue";
import StatusBadge from "@/components/base/StatusBadge.vue";
import ModalDialog from "@/components/content/ModalDialog.vue";
import DataTable, { type TableColumn } from "@/components/data/DataTable.vue";
import EmptyState from "@/components/page/EmptyState.vue";
import InfoNote from "@/components/page/InfoNote.vue";
import ListPageHeader from "@/components/page/ListPageHeader.vue";
import ListToolbar from "@/components/page/ListToolbar.vue";
import ResultBar from "@/components/page/ResultBar.vue";
import { errorMessageKey, isApiError } from "@/core/api/errors";
import { useErrorText } from "@/core/api/errorText";
import { campaignKey } from "@/core/api/queryClient";
import { campaignHomePath, useCurrentCampaign } from "@/core/campaign/campaign";
import { useCampaignQuery } from "@/core/campaign/campaignQuery";
import { usePinAction } from "@/core/content/pinAction";
import { useEntryRoute } from "@/core/ui/contentWindow";
import { useAppI18n } from "@/core/i18n";
import { useFormat } from "@/core/i18n/format";
import { useCan } from "@/core/permissions/useCan";
import { foldText } from "@/core/search/settledTerm";
import { useToast } from "@/core/ui/toast";
import ContentLanguageSwitch from "@/modules/campaign-settings/components/ContentLanguageSwitch.vue";
import CampaignReadOnlyNote from "@/modules/campaigns/components/CampaignReadOnlyNote.vue";

import {
  archiveStoryline,
  archiveStorylineSection,
  purgeStorylineSection,
  restoreStoryline,
  restoreStorylineSection,
  type StorylineListItem,
  type StorylineSectionSummary,
} from "../api";
import {
  sectionLookOf,
  sideNoteKeys,
  STATE_LOOK,
  STORYLINE_STATES,
  STORYLINE_STRUCTURES,
  STRUCTURE_LOOK,
  type TreeRow,
  treeRowsOf,
  waysOutOf,
} from "../model";
import { storylinesQuery } from "../queries";
import { storylinesRoutes } from "../routes";

// i18n-dynamic: storylines.structures.*, storylines.states.*, storylines.kinds.*, storylines.endKinds.*
const { t } = useAppI18n();
const errorText = useErrorText();
const toast = useToast();
const storylinePin = usePinAction("STORYLINE");
const sectionPin = usePinAction("STORYLINE_SECTION");
const route = useRoute();
const queryClient = useQueryClient();
const { can } = useCan();
const { campaign, campaignId, segment } = useCurrentCampaign();

const writable = computed(() => !campaign.value?.readOnly);

const term = ref("");
/** Chosen filter values per filter key (`ListToolbar`). */
const active = ref<Record<string, string[]>>({});
const chosen = (key: string) => active.value[key] ?? [];
const archived = computed(() => chosen("status").includes("archived"));

const storylines = useCampaignQuery(campaignId, (id) => storylinesQuery(id, archived.value));

/** Storylines and acts shown closed; everything starts open. */
const collapsed = ref(new Set<string>());
function toggle(key: string): void {
  const next = new Set(collapsed.value);
  if (next.has(key)) next.delete(key);
  else next.add(key);
  collapsed.value = next;
}

const searching = computed(() => !!term.value.trim());
const filtered = computed(() => searching.value || chosen("structure").length > 0 || chosen("state").length > 0);
const rows = computed(() =>
  treeRowsOf(
    storylines.data.value ?? [],
    { needle: foldText(term.value.trim()), structures: chosen("structure"), states: chosen("state") },
    collapsed.value,
  ),
);
const shownCount = computed(() => rows.value.filter((row) => row.kind === "storyline").length);
const total = computed(() => storylines.data.value?.length ?? 0);
const ways = computed(() => new Map((storylines.data.value ?? []).map((storyline) => [storyline.id, waysOutOf(storyline)])));

const filters = computed(() => [
  {
    key: "structure",
    label: t("storylines.filter.structure"),
    options: STORYLINE_STRUCTURES.map((value) => ({ value, label: t(`storylines.structures.${value}`) })),
  },
  { key: "state", label: t("storylines.filter.state"), options: STORYLINE_STATES.map((value) => ({ value, label: t(`storylines.states.${value}`) })) },
  { key: "status", label: t("storylines.filter.status"), options: [{ value: "archived", label: t("storylines.filter.archived") }] },
]);

const columns = computed<TableColumn[]>(() => [
  { key: "name", label: t("storylines.columns.name"), width: "46%" },
  { key: "kind", label: t("storylines.columns.kind") },
  { key: "state", label: t("storylines.columns.state") },
  { key: "contents", label: t("storylines.columns.contents"), class: "hidden xl:table-cell" },
]);

const params = computed(() => ({ campaign: segment.value ?? "" }));
const routes = computed(() => storylinesRoutes(segment.value ?? "", route.query));
const storylineRoute = (storyline: { id: string }) => ({
  name: "campaign-storylines-storyline",
  params: { ...params.value, storyline: toRefSegment(storyline.id) },
  query: route.query,
});
const sectionRoute = (storyline: { id: string }, section: { id: string }) => ({
  name: "campaign-storylines-section",
  params: { ...params.value, storyline: toRefSegment(storyline.id), section: toRefSegment(section.id) },
  query: route.query,
});
const storylineEntry = useEntryRoute(storylineRoute, (storyline) => routes.value.editStoryline(storyline.id));
const sectionEntry = useEntryRoute(
  (row: Extract<TreeRow, { kind: "section" }>) => sectionRoute(row.storyline, row.section),
  (row) => routes.value.editSection(row.storyline.id, row.section.id),
);
/** A scene opens itself; a storyline or act the storyline. */
const rowTo = (row: TreeRow) => (row.kind === "section" ? sectionEntry(row) : storylineEntry(row.storyline));
const breadcrumb = computed(() => [
  { label: campaign.value?.name ?? "", to: campaign.value ? campaignHomePath(campaign.value) : "/dashboard" },
  { label: t("storylines.title") },
]);

const nameOf = (row: TreeRow) =>
  row.kind === "storyline" ? row.storyline.name : row.kind === "act" ? row.group.act?.title ?? t("storylines.tree.noAct") : row.section.name;
const summaryOf = (row: TreeRow) =>
  row.kind === "storyline" ? row.storyline.summary : row.kind === "act" ? row.group.act?.summary : row.section.summary;
const sectionKindLabel = (section: StorylineSectionSummary) =>
  section.kind === "END" && section.endKind ? t(`storylines.endKinds.${section.endKind}`) : t(`storylines.kinds.${section.kind}`);
const endsOf = (storyline: StorylineListItem) => storyline.sections.filter((section) => section.kind === "END" && section.status !== "ARCHIVED").length;
const activeScenes = (sections: readonly StorylineSectionSummary[]) => sections.filter((section) => section.status !== "ARCHIVED").length;
const waysOf = (row: Extract<TreeRow, { kind: "section" }>) => ways.value.get(row.storyline.id)?.get(row.section.id) ?? 0;
/** Indentation of a row by its depth (the chevron or its room comes first). */
const indent = (row: TreeRow) => ({ paddingLeft: `${row.depth * 1.5}rem` });

const format = useFormat();
const failure = ref("");
const busy = ref(false);
const refresh = () => queryClient.invalidateQueries({ queryKey: campaignKey(campaignId.value ?? "", "storylines") });
/**
 * A scene still tied into its storyline says how: by ways, or by other scenes whose variant or entry
 * condition names it (named, as far as the list knows them); everything else as the API's error.
 */
function failureOf(error: unknown, scene?: SceneRef): string {
  const details = isApiError(error) ? (error.details as { reason?: unknown; connectionKeys?: unknown; sectionIds?: unknown } | null) : null;
  if (details?.reason !== "sectionConnected") return errorText(error);
  const ways = Array.isArray(details.connectionKeys) && details.connectionKeys.length > 0;
  const ids = Array.isArray(details.sectionIds) ? (details.sectionIds as string[]) : [];
  const names = ids.map((id) => scene?.storyline.sections.find((section) => section.id === id)?.name ?? t("common.reference.unknown"));
  if (names.length === 0) return t("storylines.errors.sectionConnected");
  const scenes = format.list(names);
  return ways ? t("storylines.errors.sectionConnectedBoth", { scenes }) : t("storylines.errors.sectionNamed", { scenes });
}
async function run(work: () => Promise<unknown>, scene?: SceneRef): Promise<void> {
  failure.value = "";
  busy.value = true;
  try {
    await work();
  } catch (error) {
    failure.value = failureOf(error, scene);
  } finally {
    busy.value = false;
    await refresh();
  }
}

const archiveMutation = useMutation({ mutationFn: (args: Parameters<typeof archiveStoryline>) => archiveStoryline(...args) });
const restoreMutation = useMutation({ mutationFn: (args: Parameters<typeof restoreStoryline>) => restoreStoryline(...args) });

function restore(storyline: { id: string; name: string }, assetVersion: number, id: string): Promise<void> {
  return run(async () => {
    await restoreMutation.mutateAsync([id, storyline.id, assetVersion]);
    toast.show(t("storylines.toast.restored", { name: storyline.name }));
  });
}

const archiving = ref<StorylineListItem | null>(null);
const archiveOpen = computed({
  get: () => archiving.value !== null,
  set: (open) => {
    if (!open && !busy.value) archiving.value = null;
  },
});
/** Archives the storyline in the open dialog with its scenes; the dialog stays open (busy) until the answer. */
async function confirmArchive(): Promise<void> {
  const storyline = archiving.value;
  const id = campaignId.value;
  if (!storyline || !id) return;
  await run(async () => {
    const done = await archiveMutation.mutateAsync([id, storyline.id, storyline.assetVersion]);
    toast.show(t("storylines.toast.archived", { name: storyline.name }), {
      action: { label: t("common.actions.undo"), run: () => restore(storyline, done.assetVersion, id) },
    });
  });
  archiving.value = null;
}

const sectionArchiveMutation = useMutation({
  mutationFn: (args: Parameters<typeof archiveStorylineSection>) => archiveStorylineSection(...args),
});
const sectionRestoreMutation = useMutation({
  mutationFn: (args: Parameters<typeof restoreStorylineSection>) => restoreStorylineSection(...args),
});
const sectionPurgeMutation = useMutation({ mutationFn: (args: Parameters<typeof purgeStorylineSection>) => purgeStorylineSection(...args) });

type SceneRef = { storyline: StorylineListItem; section: StorylineSectionSummary };

function restoreSection({ storyline, section }: SceneRef, assetVersion: number, id: string): Promise<void> {
  return run(async () => {
    await sectionRestoreMutation.mutateAsync([id, storyline.id, section.id, assetVersion]);
    toast.show(t("storylines.toast.restored", { name: section.name }));
  });
}

/** Archives a scene at once, with "Rückgängig" in the toast. */
function archiveSection(scene: SceneRef, id: string): Promise<void> {
  return run(async () => {
    const done = await sectionArchiveMutation.mutateAsync([id, scene.storyline.id, scene.section.id, scene.section.assetVersion]);
    toast.show(t("storylines.toast.sceneArchived", { name: scene.section.name }), {
      action: { label: t("common.actions.undo"), run: () => restoreSection(scene, done.assetVersion, id) },
    });
  }, scene);
}

const purging = ref<SceneRef | null>(null);
const purgeOpen = computed({
  get: () => purging.value !== null,
  set: (open) => {
    if (!open && !busy.value) purging.value = null;
  },
});
async function confirmPurge(): Promise<void> {
  const scene = purging.value;
  const id = campaignId.value;
  if (!scene || !id) return;
  await run(async () => {
    await sectionPurgeMutation.mutateAsync([id, scene.storyline.id, scene.section.id, scene.section.assetVersion]);
    toast.show(t("storylines.toast.sceneDeleted", { name: scene.section.name }));
  }, scene);
  purging.value = null;
}

function sectionMenu(row: Extract<TreeRow, { kind: "section" }>): DropdownItem[] {
  const { storyline, section } = row;
  const head: DropdownItem[] = [
    { label: t("storylines.actions.view"), icon: "aktion-ansehen", to: sectionRoute(storyline, section) },
    ...sectionPin.menuItems(section),
    { label: t("storylines.actions.openStoryline"), icon: "nav-storylines", to: storylineRoute(storyline) },
  ];
  const id = campaignId.value;
  if (!writable.value || !id || storyline.status === "ARCHIVED") return head;
  if (section.status === "ARCHIVED") {
    return [
      ...head,
      ...(can("storylines.restore")
        ? [{ label: t("storylines.actions.restore"), icon: "ui-refresh" as const, action: () => void restoreSection(row, section.assetVersion, id) }]
        : []),
      ...(can("storylines.purgeSection")
        ? [{ divider: true as const }, { label: t("storylines.actions.deleteScene"), icon: "aktion-loeschen" as const, danger: true, action: () => (purging.value = row) }]
        : []),
    ];
  }
  return [
    ...(can("storylines.update")
      ? [{ label: t("storylines.actions.edit"), icon: "aktion-bearbeiten" as const, to: routes.value.editSection(storyline.id, section.id) }]
      : []),
    ...head,
    ...(can("storylines.delete")
      ? [{ divider: true as const }, { label: t("storylines.actions.archive"), icon: "orig-truhe" as const, danger: true, action: () => void archiveSection(row, id) }]
      : []),
    ...(can("storylines.purgeSection")
      ? [{ label: t("storylines.actions.deleteScene"), icon: "aktion-loeschen" as const, danger: true, action: () => (purging.value = row) }]
      : []),
  ];
}

function menu(row: TreeRow): DropdownItem[] {
  if (row.kind === "section") return sectionMenu(row);
  const storyline = row.storyline;
  const head: DropdownItem[] = [
    { label: t("storylines.actions.view"), icon: "aktion-ansehen", to: storylineRoute(storyline) },
    ...storylinePin.menuItems(storyline),
    ...(storyline.status === "ARCHIVED"
      ? []
      : row.kind === "act" && row.group.act
        ? [{ label: t("storylines.actions.focus"), icon: "ui-crosshair" as const, to: routes.value.focus(storyline.id, row.group.act.key) }]
        : [{ label: t("storylines.actions.canvas"), icon: "orig-ebenen" as const, to: routes.value.board(storyline.id) }]),
  ];
  const id = campaignId.value;
  if (row.kind === "act" || !writable.value || !id) return head;
  if (storyline.status === "ARCHIVED") {
    return can("storylines.restore")
      ? [...head, { label: t("storylines.actions.restore"), icon: "ui-refresh", action: () => void restore(storyline, storyline.assetVersion, id) }]
      : head;
  }
  const edits: DropdownItem[] = [
    ...(can("storylines.update")
      ? [{ label: t("storylines.actions.edit"), icon: "aktion-bearbeiten" as const, to: routes.value.editStoryline(storyline.id) }]
      : []),
    ...(can("storylines.create")
      ? [{ label: t("storylines.actions.addScene"), icon: "aktion-hinzufuegen" as const, to: routes.value.newSection(storyline.id) }]
      : []),
  ];
  return can("storylines.delete")
    ? [
        ...edits,
        ...head,
        { divider: true },
        { label: t("storylines.actions.archive"), icon: "orig-truhe", danger: true, action: () => (archiving.value = storyline) },
      ]
    : [...edits, ...head];
}
</script>

<template>
  <ListPageHeader
    :title="t('storylines.title')"
    icon="nav-storylines"
    :subtitle="t('storylines.subtitle')"
    :breadcrumb="breadcrumb"
    :create-label="writable && can('storylines.create') ? t('storylines.create') : undefined"
    :create-to="routes.newStoryline()"
  />

  <CampaignReadOnlyNote class="mb-4" />
  <ListToolbar
    v-model:query="term"
    v-model:active="active"
    :placeholder="t('storylines.search.placeholder')"
    :filters="filters"
  >
    <template #beside-search>
      <ContentLanguageSwitch :campaign-id="campaignId" />
    </template>
  </ListToolbar>

  <InfoNote
    v-if="failure"
    tone="danger"
    class="mb-4"
    announce
  >
    {{ failure }}
  </InfoNote>

  <InfoNote
    v-if="storylines.isError.value"
    tone="danger"
  >
    {{ t(errorMessageKey(storylines.error.value)) }}
  </InfoNote>
  <template v-else>
    <ResultBar
      v-if="!storylines.isPending.value && total > 0"
      :views="false"
      :text="filtered ? t('storylines.shown', { count: shownCount, total }) : t('storylines.count', total, { count: total })"
    />

    <DataTable
      :columns="columns"
      :rows="rows"
      :row-to="rowTo"
      :caption="t('storylines.caption')"
      :loading="storylines.isPending.value"
    >
      <template #cell-name="{ row }">
        <div
          class="flex min-w-0 items-start gap-1.5"
          :class="row.kind === 'section' && row.section.status === 'ARCHIVED' && 'opacity-60'"
          :style="indent(row)"
        >
          <button
            v-if="row.hasChildren && !searching"
            type="button"
            class="-my-1 flex size-8 shrink-0 items-center justify-center rounded hover:bg-parchment-sunk"
            :aria-expanded="!collapsed.has(row.id)"
            :aria-label="t(collapsed.has(row.id) ? 'storylines.tree.expand' : 'storylines.tree.collapse', { name: nameOf(row) })"
            @click.stop.prevent="toggle(row.id)"
          >
            <Icon
              :name="collapsed.has(row.id) ? 'ui-chevron-right' : 'ui-chevron-down'"
              :size="20"
            />
          </button>
          <span
            v-else
            class="w-8 shrink-0"
          />
          <Icon
            :name="row.kind === 'storyline' ? 'nav-storylines' : row.kind === 'act' ? 'orig-ebenen' : sectionLookOf(row.section).icon"
            :size="row.kind === 'storyline' ? 24 : 20"
            class="mt-0.5 shrink-0 text-earth"
          />
          <div class="min-w-0">
            <RouterLink
              v-if="row.kind !== 'act'"
              :to="rowTo(row)"
              class="name-link hover:underline"
              :class="row.kind === 'storyline' ? 'text-[1.0625rem]' : 'text-[1rem]'"
            >
              {{ nameOf(row) }}
            </RouterLink>
            <span
              v-else
              class="font-semibold"
            >{{ nameOf(row) }}</span>
            <p
              v-if="summaryOf(row)"
              class="line-clamp-2 text-[0.875rem] leading-snug text-ink-2"
            >
              {{ summaryOf(row) }}
            </p>
          </div>
        </div>
      </template>
      <template #cell-kind="{ row }">
        <Badge
          v-if="row.kind === 'storyline'"
          :tone="STRUCTURE_LOOK[row.storyline.structure].tone"
          :icon="STRUCTURE_LOOK[row.storyline.structure].icon"
        >
          {{ t(`storylines.structures.${row.storyline.structure}`) }}
        </Badge>
        <span
          v-else-if="row.kind === 'act'"
          class="meta"
        >{{ t("storylines.kinds.ACT") }}</span>
        <Badge
          v-else
          :tone="sectionLookOf(row.section).tone"
          :icon="sectionLookOf(row.section).icon"
        >
          {{ sectionKindLabel(row.section) }}
        </Badge>
      </template>
      <template #cell-state="{ row }">
        <div
          v-if="row.kind === 'storyline'"
          class="flex flex-col items-start gap-1"
        >
          <Badge
            :tone="STATE_LOOK[row.storyline.state].tone"
            :icon="STATE_LOOK[row.storyline.state].icon"
          >
            {{ t(`storylines.states.${row.storyline.state}`) }}
          </Badge>
          <StatusBadge
            v-if="row.storyline.status !== 'ACTIVE'"
            :status="row.storyline.status"
          />
        </div>
        <StatusBadge
          v-else-if="row.kind === 'section' && row.section.status !== 'ACTIVE'"
          :status="row.section.status"
        />
      </template>
      <template #cell-contents="{ row }">
        <span
          v-if="row.kind === 'storyline'"
          class="num text-[0.9375rem]"
        >
          {{ t("storylines.contents.scenes", activeScenes(row.storyline.sections), { count: activeScenes(row.storyline.sections) }) }}
          · {{ t("storylines.contents.ends", endsOf(row.storyline), { count: endsOf(row.storyline) }) }}
        </span>
        <span
          v-else-if="row.kind === 'act'"
          class="num text-[0.9375rem]"
        >
          {{ t("storylines.contents.scenes", activeScenes(row.group.sections), { count: activeScenes(row.group.sections) }) }}
        </span>
        <span
          v-else-if="row.section.kind === 'SIDE'"
          class="text-[0.9375rem] text-ink-2"
        >
          {{ sideNoteKeys(row.section).map((key) => t(key)).join(" · ") }}
        </span>
        <span
          v-else-if="row.section.kind !== 'END'"
          class="num text-[0.9375rem]"
          :class="!waysOf(row) && 'text-ink-3'"
        >
          {{ waysOf(row) ? t("storylines.contents.ways", waysOf(row), { count: waysOf(row) }) : t("storylines.contents.noWay") }}
        </span>
      </template>
      <template #mobile="{ row }">
        <div
          class="flex gap-2"
          :style="{ paddingLeft: `${row.depth * 0.875}rem` }"
        >
          <button
            v-if="row.hasChildren && !searching"
            type="button"
            class="-my-1 -ml-2 flex size-11 shrink-0 items-center justify-center"
            :aria-expanded="!collapsed.has(row.id)"
            :aria-label="t(collapsed.has(row.id) ? 'storylines.tree.expand' : 'storylines.tree.collapse', { name: nameOf(row) })"
            @click.stop.prevent="toggle(row.id)"
          >
            <Icon
              :name="collapsed.has(row.id) ? 'ui-chevron-right' : 'ui-chevron-down'"
              :size="22"
            />
          </button>
          <Icon
            :name="row.kind === 'storyline' ? 'nav-storylines' : row.kind === 'act' ? 'orig-ebenen' : sectionLookOf(row.section).icon"
            :size="24"
            class="mt-0.5 shrink-0 text-earth"
          />
          <div class="min-w-0 flex-1">
            <p
              class="leading-tight"
              :class="row.kind === 'act' ? 'font-semibold' : 'name-link text-[1.0625rem]'"
            >
              {{ nameOf(row) }}
            </p>
            <p
              v-if="summaryOf(row)"
              class="mt-0.5 line-clamp-2 text-[0.9375rem] leading-snug text-ink-2"
            >
              {{ summaryOf(row) }}
            </p>
            <div
              v-if="row.kind !== 'act'"
              class="mt-1.5 flex flex-wrap items-center gap-2"
            >
              <template v-if="row.kind === 'storyline'">
                <Badge
                  :tone="STRUCTURE_LOOK[row.storyline.structure].tone"
                  :icon="STRUCTURE_LOOK[row.storyline.structure].icon"
                >
                  {{ t(`storylines.structures.${row.storyline.structure}`) }}
                </Badge>
                <Badge
                  :tone="STATE_LOOK[row.storyline.state].tone"
                  :icon="STATE_LOOK[row.storyline.state].icon"
                >
                  {{ t(`storylines.states.${row.storyline.state}`) }}
                </Badge>
              </template>
              <Badge
                v-else
                :tone="sectionLookOf(row.section).tone"
                :icon="sectionLookOf(row.section).icon"
              >
                {{ sectionKindLabel(row.section) }}
              </Badge>
              <StatusBadge
                v-if="(row.kind === 'storyline' ? row.storyline.status : row.section.status) !== 'ACTIVE'"
                :status="row.kind === 'storyline' ? row.storyline.status : row.section.status"
              />
            </div>
          </div>
        </div>
      </template>
      <template #actions="{ row }">
        <DropdownMenu
          v-if="row.kind !== 'act'"
          :items="menu(row)"
          :label="t('storylines.actions.menu', { name: nameOf(row) })"
        />
      </template>
      <template #empty>
        <EmptyState
          v-if="filtered"
          compact
          icon="aktion-suchen"
          :text="t('storylines.emptyFilter')"
        />
        <EmptyState
          v-else
          icon="nav-storylines"
          :text="archived ? t('storylines.emptyArchived') : t('storylines.empty')"
        >
          <template
            v-if="writable && !archived && can('storylines.create')"
            #action
          >
            <BaseButton
              icon="aktion-hinzufuegen"
              :to="routes.newStoryline()"
            >
              {{ t("storylines.create") }}
            </BaseButton>
          </template>
        </EmptyState>
      </template>
    </DataTable>
  </template>

  <ModalDialog
    v-model="archiveOpen"
    :title="t('storylines.archive.title')"
    :busy="busy"
  >
    <p>{{ t("storylines.archive.text", { name: archiving?.name ?? "" }) }}</p>
    <template #footer>
      <BaseButton
        :disabled="busy"
        @click="archiving = null"
      >
        {{ t("common.actions.cancel") }}
      </BaseButton>
      <BaseButton
        variant="danger"
        icon="orig-truhe"
        :loading="busy"
        @click="confirmArchive"
      >
        {{ t("storylines.archive.confirm") }}
      </BaseButton>
    </template>
  </ModalDialog>

  <ModalDialog
    v-model="purgeOpen"
    :title="t('storylines.purge.title')"
    :busy="busy"
  >
    <p>{{ t("storylines.purge.text", { name: purging?.section.name ?? "" }) }}</p>
    <template #footer>
      <BaseButton
        :disabled="busy"
        @click="purging = null"
      >
        {{ t("common.actions.cancel") }}
      </BaseButton>
      <BaseButton
        variant="danger"
        icon="aktion-loeschen"
        :loading="busy"
        @click="confirmPurge"
      >
        {{ t("storylines.purge.confirm") }}
      </BaseButton>
    </template>
  </ModalDialog>

  <RouterView :key="$route.fullPath" />
</template>
