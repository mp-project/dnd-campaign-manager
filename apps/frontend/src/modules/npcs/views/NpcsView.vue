<script setup lang="ts">
/**
 * The persons of the campaign as a list or as cards (desktop, remembered in this browser). Game
 * master and editors (`/k/<campaign>/welt/personen`) see every person with attitude, life status and
 * who sees it (its share), and archive/restore; players (`…/spiel/personen`) see the persons shared
 * with them in the player view. Search and filters narrow the list; a row opens the dialog
 * (`…/:npc`).
 */
import { toRefSegment } from "@dnd/contracts";
import { useMutation, useQueries, useQueryClient } from "@tanstack/vue-query";
import { computed, ref, watch } from "vue";
import { useRoute } from "vue-router";

import Badge from "@/components/base/Badge.vue";
import BaseButton from "@/components/base/BaseButton.vue";
import DropdownMenu, { type DropdownItem } from "@/components/base/DropdownMenu.vue";
import Icon from "@/components/base/Icon.vue";
import StatusBadge from "@/components/base/StatusBadge.vue";
import ModalDialog from "@/components/content/ModalDialog.vue";
import DataTable, { type TableColumn } from "@/components/data/DataTable.vue";
import GridCard from "@/components/data/GridCard.vue";
import GridCardSkeleton from "@/components/data/GridCardSkeleton.vue";
import VisibilityLabel from "@/components/data/VisibilityLabel.vue";
import SkeletonSwitch from "@/components/base/SkeletonSwitch.vue";
import EmptyState from "@/components/page/EmptyState.vue";
import InfoNote from "@/components/page/InfoNote.vue";
import ListPageHeader from "@/components/page/ListPageHeader.vue";
import ListToolbar from "@/components/page/ListToolbar.vue";
import ResultBar from "@/components/page/ResultBar.vue";
import { errorMessageKey } from "@/core/api/errors";
import { useErrorText } from "@/core/api/errorText";
import { campaignKey } from "@/core/api/queryClient";
import { campaignHomePath, useCampaignEdition, useCurrentCampaign } from "@/core/campaign/campaign";
import { useCampaignQuery } from "@/core/campaign/campaignQuery";
import { usePinAction } from "@/core/content/pinAction";
import { pruneDerivedFilters } from "@/core/ui/listFilters";
import { useAppI18n, useGlossary } from "@/core/i18n";
import { logger } from "@/core/log";
import { useEntryRoute } from "@/core/ui/contentWindow";
import { useCan } from "@/core/permissions/useCan";
import { foldText } from "@/core/search/settledTerm";
import { useToast } from "@/core/ui/toast";
import type { Visibility } from "@/core/ui/visibility";
import ContentLanguageSwitch from "@/modules/campaign-settings/components/ContentLanguageSwitch.vue";
import CampaignReadOnlyNote from "@/modules/campaigns/components/CampaignReadOnlyNote.vue";
import { contentSharesQuery } from "@/modules/content-shares/queries";
import { assetCoversQuery } from "@/modules/media/queries";

import { archiveNpc, type NpcListItem, restoreNpc } from "../api";
import NpcPortrait from "../components/NpcPortrait.vue";
import { useNpcTemplateImport } from "../npcTemplateImport";
import {
  compareNpcs,
  npcMatches,
  NPC_ATTITUDE_LOOK,
  NPC_ATTITUDES,
  NPC_LIFE_STATUS_TONE,
  NPC_LIFE_STATUSES,
  NPC_ROLE_LOOK,
  NPC_ROLES,
  speciesNameOf,
} from "../model";
import { npcsQuery } from "../queries";
import { useImportMenu } from "@/modules/import-export/importEntry";
import { usePublishAction } from "@/modules/marketplace/publishAction";
import OriginBadge from "@/modules/import-export/components/OriginBadge.vue";
import { useContentOrigins } from "@/modules/import-export/origins";

const { t } = useAppI18n();
const { term: glossary } = useGlossary();
const edition = useCampaignEdition();
const errorText = useErrorText();
const toast = useToast();
const pinAction = usePinAction("NPC");
const publishAction = usePublishAction();
const route = useRoute();
const queryClient = useQueryClient();
const { can } = useCan();
const { campaign, campaignId, segment } = useCurrentCampaign();

const player = computed(() => route.meta.area === "player");
const writable = computed(() => !player.value && !campaign.value?.readOnly);

const term = ref("");
/** Chosen filter values per filter key (`ListToolbar`). */
const active = ref<Record<string, string[]>>({});
const chosen = (key: string) => active.value[key] ?? [];
const archived = computed(() => chosen("status").includes("archived"));
const sort = ref("name");

const npcs = useCampaignQuery(campaignId, (id) => npcsQuery(id, archived.value));
/** Where taken-over content came from (official or a marketplace package), marked beside its name. */
const origins = useContentOrigins(campaignId, () => (npcs.data.value ?? []).map((row) => row.assetId));
/** Who sees a person is its share; only game master and editors ask. */
const shares = useCampaignQuery(campaignId, (id) => contentSharesQuery(id), () => !player.value);

/** The portraits, one request per hundred persons (the route's limit). */
const COVER_BATCH = 100;
const coverPages = useQueries({
  queries: computed(() => {
    const id = campaignId.value;
    const ids = (npcs.data.value ?? []).map((npc) => npc.assetId);
    if (!id) return [];
    return Array.from({ length: Math.ceil(ids.length / COVER_BATCH) }, (_, page) =>
      assetCoversQuery(id, ids.slice(page * COVER_BATCH, (page + 1) * COVER_BATCH)),
    );
  }),
});
const coverOf = (npc: NpcListItem) => {
  for (const page of coverPages.value) {
    const cover = page.data?.get(npc.assetId);
    if (cover) return cover;
  }
  return null;
};

/** Who sees a person (its share); null until the shares are known, so nothing claims "game master only" too early. */
const visibilityOf = (npc: NpcListItem): Visibility | null => {
  const known = shares.data.value;
  if (!known) return null;
  const share = known.get(npc.assetId);
  return !share ? "gm" : share.audience === "ALL_PLAYERS" ? "all" : "selected";
};

/** Search or a filter narrows the list ("Archiviert" chooses another list, it narrows nothing). */
const filtered = computed(() => !!term.value.trim() || Object.entries(active.value).some(([key, values]) => key !== "status" && values.length > 0));
const rows = computed(() => {
  const criteria = {
    needle: foldText(term.value.trim()),
    roles: chosen("role"),
    attitudes: chosen("attitude"),
    lifeStatuses: chosen("lifeStatus"),
    locations: chosen("location"),
    visibility: chosen("visibility"),
    visibilityOf,
  };
  return (npcs.data.value ?? []).filter((npc) => npcMatches(npc, criteria)).sort(compareNpcs(sort.value));
});
const total = computed(() => npcs.data.value?.length ?? 0);

// i18n-dynamic: npcs.roles.*, npcs.attitudes.*, npcs.lifeStatuses.*, common.visibility.*
const filters = computed(() => {
  const places = new Map((npcs.data.value ?? []).flatMap((npc) => (npc.location ? [[npc.location.assetId, npc.location.name] as const] : [])));
  return [
    { key: "role", label: t("npcs.filter.role"), options: NPC_ROLES.map((value) => ({ value, label: t(`npcs.roles.${value}`) })) },
    ...(places.size
      ? [
          {
            key: "location",
            label: t("npcs.filter.location"),
            options: [...places].map(([value, label]) => ({ value, label })).sort((left, right) => left.label.localeCompare(right.label)),
          },
        ]
      : []),
    ...(player.value
      ? []
      : [
          {
            key: "attitude",
            label: t("npcs.filter.attitude"),
            options: NPC_ATTITUDES.map((value) => ({ value, label: t(`npcs.attitudes.${value}`) })),
          },
          {
            key: "lifeStatus",
            label: t("npcs.filter.lifeStatus"),
            options: NPC_LIFE_STATUSES.map((value) => ({ value, label: t(`npcs.lifeStatuses.${value}`) })),
          },
          // Offered once the shares are known; without them nobody can tell who sees a person.
          ...(shares.data.value
            ? [
                {
                  key: "visibility",
                  label: t("npcs.filter.visibility"),
                  options: (["all", "selected", "gm"] as const).map((value) => ({ value, label: t(`common.visibility.${value}.label`) })),
                },
              ]
            : []),
          { key: "status", label: t("npcs.filter.status"), options: [{ value: "archived", label: t("npcs.filter.archived") }] },
        ]),
  ];
});
pruneDerivedFilters(active, () => filters.value, ["location"]);
const sortOptions = computed(() => [
  { value: "name", label: t("npcs.sort.name") },
  ...(player.value ? [] : [{ value: "attitude", label: t("npcs.sort.attitude") }]),
  { value: "updated", label: t("npcs.sort.updated") },
]);

const columns = computed<TableColumn[]>(() => [
  { key: "name", label: t("npcs.columns.name"), width: "34%" },
  { key: "role", label: t("npcs.columns.role") },
  // Species and place get their own columns only on wide screens (else the table would scroll); below the name otherwise.
  { key: "species", label: glossary("species", edition.value), class: "hidden 2xl:table-cell" },
  { key: "location", label: t("npcs.columns.location"), class: "hidden 2xl:table-cell" },
  ...(player.value
    ? []
    : [
        { key: "attitude", label: t("npcs.columns.attitude") },
        { key: "visibility", label: t("npcs.columns.visibility") },
      ]),
]);

// Cards or list, remembered in this browser (the cards only on wide screens).
const VIEW_KEY = "questaria.npcs.view";
function storedView(): "grid" | "list" {
  try {
    return localStorage.getItem(VIEW_KEY) === "grid" ? "grid" : "list";
  } catch (error) {
    // Without storage the list shows, as for a first visit.
    logger.warn("Persons view could not be read", { error });
    return "list";
  }
}
const view = ref<"grid" | "list">(storedView());
watch(view, (value) => {
  try {
    localStorage.setItem(VIEW_KEY, value);
  } catch (error) {
    // The choice then lasts for this page only.
    logger.warn("Persons view could not be stored", { error });
  }
});

const params = computed(() => ({ campaign: segment.value ?? "" }));
const viewRoute = (npc: { id: string }) => ({
  name: player.value ? "player-npcs-npc" : "campaign-npcs-npc",
  params: { ...params.value, npc: toRefSegment(npc.id) },
  query: route.query,
});
const editRoute = (npc: { id: string }) => ({
  name: "campaign-npcs-edit",
  params: { ...params.value, npc: toRefSegment(npc.id) },
  query: route.query,
});
const entryRoute = useEntryRoute(viewRoute, editRoute);
const breadcrumb = computed(() => [
  { label: campaign.value?.name ?? "", to: campaign.value ? campaignHomePath(campaign.value) : "/dashboard" },
  { label: t("npcs.title") },
]);

const failure = ref("");
const busy = ref(false);
const refresh = () => queryClient.invalidateQueries({ queryKey: campaignKey(campaignId.value ?? "", "npcs") });
async function run(work: () => Promise<unknown>): Promise<void> {
  failure.value = "";
  busy.value = true;
  try {
    await work();
  } catch (error) {
    failure.value = errorText(error);
  } finally {
    busy.value = false;
    await refresh();
  }
}

const archiveMutation = useMutation({ mutationFn: (args: Parameters<typeof archiveNpc>) => archiveNpc(...args) });
const restoreMutation = useMutation({ mutationFn: (args: Parameters<typeof restoreNpc>) => restoreNpc(...args) });

function restore(npc: { id: string; name: string }, assetVersion: number, id: string): Promise<void> {
  return run(async () => {
    await restoreMutation.mutateAsync([id, npc.id, assetVersion]);
    toast.show(t("npcs.toast.restored", { name: npc.name }));
  });
}

type FullRow = Extract<NpcListItem, { view: "FULL" }>;
const archiving = ref<FullRow | null>(null);
const archiveOpen = computed({
  get: () => archiving.value !== null,
  set: (open) => {
    if (!open && !busy.value) archiving.value = null;
  },
});
/** Archives the person in the open dialog, which stays open (busy) until the answer. */
async function confirmArchive(): Promise<void> {
  const npc = archiving.value;
  const id = campaignId.value;
  if (!npc || !id) return;
  // Archiving ends the person's share, and restoring doesn't bring it back: the toast says so.
  const visibility = visibilityOf(npc);
  const shared = visibility === "all" || visibility === "selected";
  await run(async () => {
    const done = await archiveMutation.mutateAsync([id, npc.id, npc.assetVersion]);
    toast.show(t(shared ? "npcs.toast.archivedShareEnded" : "npcs.toast.archived", { name: npc.name }), {
      action: { label: t("common.actions.undo"), run: () => restore(npc, done.assetVersion, id) },
    });
  });
  archiving.value = null;
}

function menu(npc: NpcListItem): DropdownItem[] {
  const head: DropdownItem[] = [
    { label: t("npcs.actions.view"), icon: "aktion-ansehen", to: viewRoute(npc) },
    ...pinAction.menuItems(npc), ...publishAction.menuItems(npc),
  ];
  const id = campaignId.value;
  if (npc.view !== "FULL" || !writable.value || !id) return head;
  if (npc.status === "ARCHIVED") {
    return can("npcs.restore")
      ? [...head, { label: t("npcs.actions.restore"), icon: "ui-refresh", action: () => void restore(npc, npc.assetVersion, id) }]
      : head;
  }
  const edit: DropdownItem[] = can("npcs.update") ? [{ label: t("npcs.actions.edit"), icon: "aktion-bearbeiten", to: editRoute(npc) }] : [];
  return can("npcs.delete")
    ? [...head, ...edit, { divider: true }, { label: t("npcs.actions.archive"), icon: "orig-truhe", danger: true, action: () => (archiving.value = npc) }]
    : [...head, ...edit];
}

const template = useNpcTemplateImport();
const templateFile = ref<HTMLInputElement | null>(null);
const importMenu = useImportMenu("npcs", () =>
  can("npcs.create") ? [{ label: t("npcs.template.menu"), icon: "ui-scroll", action: () => templateFile.value?.click(), track: "npcs.template.open" }] : [],
);

function onTemplateChosen(event: Event): void {
  const input = event.target as HTMLInputElement;
  const file = input.files?.[0];
  input.value = "";
  if (file) void template.open(file);
}
</script>

<template>
  <ListPageHeader
    v-bind="importMenu"
    :title="t('npcs.title')"
    icon="nav-personen"
    :subtitle="player ? t('npcs.playerSubtitle') : t('npcs.subtitle')"
    :breadcrumb="breadcrumb"
    :create-label="writable && can('npcs.create') ? t('npcs.create') : undefined"
    :create-to="{ name: 'campaign-npcs-new', params, query: route.query }"
  />

  <input
    v-if="!player"
    ref="templateFile"
    type="file"
    accept=".pdf,application/pdf"
    class="sr-only"
    tabindex="-1"
    aria-hidden="true"
    @change="onTemplateChosen"
  >
  <CampaignReadOnlyNote
    v-if="!player"
    class="mb-4"
  />
  <ListToolbar
    v-model:query="term"
    v-model:active="active"
    v-model:sort="sort"
    :placeholder="t('npcs.search.placeholder')"
    :filters="filters"
    :sort-options="sortOptions"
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
    v-if="npcs.isError.value"
    tone="danger"
  >
    {{ t(errorMessageKey(npcs.error.value)) }}
  </InfoNote>
  <template v-else>
    <ResultBar
      v-if="!npcs.isPending.value && total > 0"
      v-model:sort="sort"
      v-model:view="view"
      views
      :sort-options="sortOptions"
      :text="filtered ? t('npcs.shown', { count: rows.length, total }) : t('npcs.count', total, { count: total })"
    />

    <!-- Cards (desktop); phones always get the list's compact rows, and an empty result the list's note. -->
    <template v-if="view === 'grid'">
      <SkeletonSwitch
        v-if="npcs.isPending.value"
        loading
        class="hidden md:block"
      >
        <template #skeleton>
          <div class="grid gap-4 md:grid-cols-2 2xl:grid-cols-3">
            <GridCardSkeleton
              v-for="index in 6"
              :key="index"
            />
          </div>
        </template>
      </SkeletonSwitch>
      <ul
        v-else-if="rows.length"
        class="hidden gap-4 md:grid md:grid-cols-2 2xl:grid-cols-3"
        :aria-label="t('npcs.caption')"
      >
        <li
          v-for="row in rows"
          :key="row.id"
        >
          <GridCard
            :title="row.name"
            :description="row.summary ?? undefined"
            :to="entryRoute(row)"
            class="h-full"
          >
            <template #media>
              <NpcPortrait
                :campaign-id="campaignId ?? ''"
                :name="row.name"
                :role="row.role"
                :cover="coverOf(row)"
                :size="56"
              />
            </template>
            <template #actions>
              <DropdownMenu
                :items="menu(row)"
                :label="t('npcs.actions.menu', { name: row.name })"
                class="-mt-2 -mr-2"
              />
            </template>
            <template #badges>
              <Badge :tone="NPC_ROLE_LOOK[row.role].tone">
                {{ t(`npcs.roles.${row.role}`) }}
              </Badge>
              <template v-if="row.view === 'FULL'">
                <Badge
                  :tone="NPC_ATTITUDE_LOOK[row.attitude].tone"
                  :icon="NPC_ATTITUDE_LOOK[row.attitude].icon"
                >
                  {{ t(`npcs.attitudes.${row.attitude}`) }}
                </Badge>
                <Badge
                  v-if="row.lifeStatus !== 'ALIVE'"
                  :tone="NPC_LIFE_STATUS_TONE[row.lifeStatus]"
                >
                  {{ t(`npcs.lifeStatuses.${row.lifeStatus}`) }}
                </Badge>
                <StatusBadge
                  v-if="row.status !== 'ACTIVE'"
                  :status="row.status"
                />
                <Badge
                  v-if="row.hasStatBlock"
                  icon="ui-shield"
                >
                  {{ t("npcs.hasStatBlock") }}
                </Badge>
              </template>
            </template>
            <p
              v-if="row.epithet || row.roleLabel || speciesNameOf(row)"
              class="meta mb-2 flex flex-wrap gap-x-3"
            >
              <span
                v-if="row.epithet"
                class="italic"
              >{{ row.epithet }}</span>
              <span v-if="row.roleLabel">{{ row.roleLabel }}</span>
              <span v-if="speciesNameOf(row)">{{ speciesNameOf(row) }}</span>
            </p>
            <div class="flex flex-wrap items-center justify-between gap-2">
              <span
                class="inline-flex min-w-0 items-center gap-1.5"
                :class="!row.location && 'text-ink-3'"
              >
                <Icon
                  name="nav-orte"
                  :size="16"
                />
                {{ row.location?.name ?? t("npcs.noLocation") }}
              </span>
              <VisibilityLabel
                v-if="row.view === 'FULL' && visibilityOf(row)"
                :value="visibilityOf(row)!"
                short
                :size="16"
                class="text-ink-2"
              />
            </div>
          </GridCard>
        </li>
      </ul>
    </template>

    <DataTable
      :columns="columns"
      :rows="rows"
      :row-to="entryRoute"
      :caption="t('npcs.caption')"
      :loading="npcs.isPending.value"
      :class="view === 'grid' && (npcs.isPending.value || rows.length > 0) && 'md:hidden'"
    >
      <template #cell-name="{ row }">
        <div class="flex min-w-0 items-center gap-3">
          <NpcPortrait
            :campaign-id="campaignId ?? ''"
            :name="row.name"
            :role="row.role"
            :cover="coverOf(row)"
          />
          <div class="min-w-0">
            <RouterLink
              :to="entryRoute(row)"
              class="name-link text-[1.0625rem] hover:underline"
            >
              {{ row.name }}
            </RouterLink>
            <OriginBadge
              v-if="origins.of(row.assetId)"
              class="ml-1.5 align-middle"
              :origin="origins.of(row.assetId)!"
            />
            <span
              v-if="row.view === 'FULL' && row.hasStatBlock"
              class="ml-1.5 inline-flex align-middle text-ink-2"
              :title="t('npcs.hasStatBlock')"
            >
              <Icon
                name="ui-shield"
                :size="16"
              />
              <span class="sr-only">{{ t("npcs.hasStatBlock") }}</span>
            </span>
            <p
              v-if="row.epithet"
              class="text-[0.875rem] text-ink-2 italic"
            >
              {{ row.epithet }}
            </p>
            <p
              v-if="row.summary"
              class="line-clamp-2 text-[0.875rem] leading-snug text-ink-2"
            >
              {{ row.summary }}
            </p>
            <p
              v-if="speciesNameOf(row) || row.location"
              class="meta mt-0.5 flex flex-wrap items-center gap-x-3 2xl:hidden"
            >
              <span v-if="speciesNameOf(row)">{{ speciesNameOf(row) }}</span>
              <span
                v-if="row.location"
                class="inline-flex items-center gap-1"
              >
                <Icon
                  name="nav-orte"
                  :size="16"
                />
                {{ row.location.name }}
              </span>
            </p>
          </div>
        </div>
      </template>
      <template #cell-role="{ row }">
        <div class="flex flex-col items-start gap-1">
          <Badge :tone="NPC_ROLE_LOOK[row.role].tone">
            {{ t(`npcs.roles.${row.role}`) }}
          </Badge>
          <span
            v-if="row.roleLabel"
            class="text-[0.875rem] text-ink-2"
          >{{ row.roleLabel }}</span>
        </div>
      </template>
      <template #cell-species="{ row }">
        <span v-if="speciesNameOf(row)">{{ speciesNameOf(row) }}</span>
        <span
          v-else
          class="text-ink-3"
        >–</span>
      </template>
      <template #cell-location="{ row }">
        <span
          v-if="row.location"
          class="inline-flex items-center gap-1.5"
        >
          <Icon
            name="nav-orte"
            :size="16"
            class="shrink-0 text-earth"
          />
          {{ row.location.name }}
        </span>
        <span
          v-else
          class="text-ink-3"
        >–</span>
      </template>
      <template #cell-attitude="{ row }">
        <div
          v-if="row.view === 'FULL'"
          class="flex flex-col items-start gap-1"
        >
          <Badge
            :tone="NPC_ATTITUDE_LOOK[row.attitude].tone"
            :icon="NPC_ATTITUDE_LOOK[row.attitude].icon"
          >
            {{ t(`npcs.attitudes.${row.attitude}`) }}
          </Badge>
          <Badge
            v-if="row.lifeStatus !== 'ALIVE'"
            :tone="NPC_LIFE_STATUS_TONE[row.lifeStatus]"
          >
            {{ t(`npcs.lifeStatuses.${row.lifeStatus}`) }}
          </Badge>
        </div>
      </template>
      <template #cell-visibility="{ row }">
        <div
          v-if="row.view === 'FULL'"
          class="flex flex-col items-start gap-1"
        >
          <VisibilityLabel
            v-if="visibilityOf(row)"
            :value="visibilityOf(row)!"
            short
            :size="16"
            class="text-[0.8125rem] text-ink-2"
          />
          <StatusBadge
            v-if="row.status !== 'ACTIVE'"
            :status="row.status"
          />
        </div>
      </template>
      <template #mobile="{ row }">
        <div class="flex gap-3">
          <NpcPortrait
            :campaign-id="campaignId ?? ''"
            :name="row.name"
            :role="row.role"
            :cover="coverOf(row)"
            :size="52"
          />
          <div class="min-w-0 flex-1">
            <p class="name-link text-[1.125rem] leading-tight">
              {{ row.name }}
              <span
                v-if="row.view === 'FULL' && row.hasStatBlock"
                class="ml-1 inline-flex align-middle text-ink-2"
                :title="t('npcs.hasStatBlock')"
              >
                <Icon
                  name="ui-shield"
                  :size="16"
                />
                <span class="sr-only">{{ t("npcs.hasStatBlock") }}</span>
              </span>
            </p>
            <p
              v-if="row.epithet"
              class="text-[0.875rem] text-ink-2 italic"
            >
              {{ row.epithet }}
            </p>
            <p
              v-if="row.summary"
              class="mt-0.5 line-clamp-2 text-[0.9375rem] leading-snug text-ink-2"
            >
              {{ row.summary }}
            </p>
            <div class="mt-1.5 flex flex-wrap items-center gap-2">
              <Badge :tone="NPC_ROLE_LOOK[row.role].tone">
                {{ t(`npcs.roles.${row.role}`) }}
              </Badge>
              <template v-if="row.view === 'FULL'">
                <Badge
                  :tone="NPC_ATTITUDE_LOOK[row.attitude].tone"
                  :icon="NPC_ATTITUDE_LOOK[row.attitude].icon"
                >
                  {{ t(`npcs.attitudes.${row.attitude}`) }}
                </Badge>
                <Badge
                  v-if="row.lifeStatus !== 'ALIVE'"
                  :tone="NPC_LIFE_STATUS_TONE[row.lifeStatus]"
                >
                  {{ t(`npcs.lifeStatuses.${row.lifeStatus}`) }}
                </Badge>
                <StatusBadge
                  v-if="row.status !== 'ACTIVE'"
                  :status="row.status"
                />
              </template>
              <span
                v-if="row.roleLabel"
                class="meta"
              >{{ row.roleLabel }}</span>
              <span
                v-if="speciesNameOf(row)"
                class="meta"
              >{{ speciesNameOf(row) }}</span>
              <span
                v-if="row.location"
                class="meta inline-flex items-center gap-1"
              >
                <Icon
                  name="nav-orte"
                  :size="16"
                />
                {{ row.location.name }}
              </span>
              <VisibilityLabel
                v-if="row.view === 'FULL' && visibilityOf(row)"
                :value="visibilityOf(row)!"
                short
                :size="16"
                class="meta"
              />
            </div>
          </div>
        </div>
      </template>
      <template #actions="{ row }">
        <DropdownMenu
          :items="menu(row)"
          :label="t('npcs.actions.menu', { name: row.name })"
        />
      </template>
      <template #empty>
        <EmptyState
          v-if="filtered"
          compact
          icon="aktion-suchen"
          :text="t('npcs.emptyFilter')"
        />
        <EmptyState
          v-else
          icon="nav-personen"
          :text="archived ? t('npcs.emptyArchived') : player ? t('npcs.emptyPlayer') : t('npcs.empty')"
        >
          <template
            v-if="writable && !archived && can('npcs.create')"
            #action
          >
            <BaseButton
              icon="aktion-hinzufuegen"
              :to="{ name: 'campaign-npcs-new', params, query: route.query }"
            >
              {{ t("npcs.create") }}
            </BaseButton>
          </template>
        </EmptyState>
      </template>
    </DataTable>
  </template>

  <ModalDialog
    v-model="archiveOpen"
    :title="t('npcs.archive.title')"
    :busy="busy"
  >
    <p>{{ t("npcs.archive.text", { name: archiving?.name ?? "" }) }}</p>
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
        {{ t("npcs.archive.confirm") }}
      </BaseButton>
    </template>
  </ModalDialog>

  <RouterView :key="$route.fullPath" />
</template>
