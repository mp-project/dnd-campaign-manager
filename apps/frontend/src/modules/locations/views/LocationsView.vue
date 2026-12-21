<script setup lang="ts">
/**
 * The places of the campaign as a tree: every place below the one it lies in, siblings by name.
 * Game master and editors (`/k/<campaign>/welt/orte`) see every place with who sees it (its share)
 * and archive/restore; players (`…/spiel/orte`) see the places shared with them, each below the
 * nearest place above it they know. Search and filters narrow the tree but keep the places above a
 * hit, so it still reads as a tree. A row opens the dialog (`…/:location`).
 */
import { toRefSegment } from "@dnd/contracts";
import { useMutation, useQueryClient } from "@tanstack/vue-query";
import { computed, ref } from "vue";
import { useRoute } from "vue-router";

import Badge from "@/components/base/Badge.vue";
import DropdownMenu, { type DropdownItem } from "@/components/base/DropdownMenu.vue";
import Icon from "@/components/base/Icon.vue";
import StatusBadge from "@/components/base/StatusBadge.vue";
import ModalDialog from "@/components/content/ModalDialog.vue";
import BaseButton from "@/components/base/BaseButton.vue";
import DataTable, { type TableColumn } from "@/components/data/DataTable.vue";
import VisibilityLabel from "@/components/data/VisibilityLabel.vue";
import EmptyState from "@/components/page/EmptyState.vue";
import InfoNote from "@/components/page/InfoNote.vue";
import ListPageHeader from "@/components/page/ListPageHeader.vue";
import ListToolbar from "@/components/page/ListToolbar.vue";
import ResultBar from "@/components/page/ResultBar.vue";
import { errorMessageKey } from "@/core/api/errors";
import { useErrorText } from "@/core/api/errorText";
import { campaignKey } from "@/core/api/queryClient";
import { campaignHomePath, useCurrentCampaign } from "@/core/campaign/campaign";
import { useCampaignQuery } from "@/core/campaign/campaignQuery";
import { usePinAction } from "@/core/content/pinAction";
import { useAppI18n } from "@/core/i18n";
import { useEntryRoute } from "@/core/ui/contentWindow";
import { useCan } from "@/core/permissions/useCan";
import { foldText } from "@/core/search/settledTerm";
import type { Visibility } from "@/core/ui/visibility";
import { useToast } from "@/core/ui/toast";
import ContentLanguageSwitch from "@/modules/campaign-settings/components/ContentLanguageSwitch.vue";
import CampaignReadOnlyNote from "@/modules/campaigns/components/CampaignReadOnlyNote.vue";
import { contentSharesQuery } from "@/modules/content-shares/queries";

import LocationsTabs from "../components/LocationsTabs.vue";
import { archiveLocation, type LocationListItem, restoreLocation } from "../api";
import {
  LOCATION_ACCESSIBILITIES,
  LOCATION_ACCESSIBILITY_LOOK,
  LOCATION_CONDITION_TONE,
  LOCATION_TYPE_LEVELS,
  LOCATION_TYPE_LOOK,
  LOCATION_TYPES,
  MAX_LEVEL,
  narrowTree,
  toTree,
} from "../model";
import { locationsQuery } from "../queries";
import { useImportMenu } from "@/modules/import-export/importEntry";
import { usePublishAction } from "@/modules/marketplace/publishAction";
import OriginBadge from "@/modules/import-export/components/OriginBadge.vue";
import { useContentOrigins } from "@/modules/import-export/origins";

const { t } = useAppI18n();
const errorText = useErrorText();
const toast = useToast();
const pinAction = usePinAction("LOCATION");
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

const places = useCampaignQuery(campaignId, (id) => locationsQuery(id, archived.value));
/** Where taken-over content came from (official or a marketplace package), marked beside its name. */
const origins = useContentOrigins(campaignId, () => (places.data.value ?? []).map((row) => row.assetId));
/** Who sees a place is its share; only game master and editors ask. */
const shares = useCampaignQuery(campaignId, (id) => contentSharesQuery(id), () => !player.value);

/** Who sees a place (its share); null until the shares are known, so nothing claims "game master only" too early. */
const visibilityOf = (place: { assetId: string }): Visibility | null => {
  const known = shares.data.value;
  if (!known) return null;
  const share = known.get(place.assetId);
  return !share ? "gm" : share.audience === "ALL_PLAYERS" ? "all" : "selected";
};

/** Search or a filter narrows the list ("Archiviert" chooses another list, it narrows nothing). */
const filtered = computed(() => !!term.value.trim() || Object.entries(active.value).some(([key, values]) => key !== "status" && values.length > 0));
const rows = computed(() => {
  const all = places.data.value ?? [];
  const needle = foldText(term.value.trim());
  const types = chosen("type");
  const access = chosen("accessibility");
  const visibility = chosen("visibility");
  const matches = (place: LocationListItem) =>
    (!needle || [place.name, place.epithet ?? "", place.summary ?? ""].some((text) => foldText(text).includes(needle))) &&
    (!types.length || types.includes(place.type)) &&
    (!access.length || access.includes(place.accessibility)) &&
    (!visibility.length || visibility.includes(visibilityOf(place) ?? ""));
  const narrowed = needle || types.length || access.length || visibility.length ? narrowTree(all, matches) : all.map((place) => ({ ...place, context: false }));
  return toTree(narrowed);
});
const total = computed(() => places.data.value?.length ?? 0);
const shown = computed(() => rows.value.filter((row) => !row.context).length);

// i18n-dynamic: locations.types.*, locations.accessibility.*, locations.conditions.*, common.visibility.*
const filters = computed(() => [
  { key: "type", label: t("locations.filter.type"), options: LOCATION_TYPES.map((value) => ({ value, label: t(`locations.types.${value}`) })) },
  {
    key: "accessibility",
    label: t("locations.filter.accessibility"),
    options: LOCATION_ACCESSIBILITIES.map((value) => ({ value, label: t(`locations.accessibility.${value}`) })),
  },
  ...(player.value
    ? []
    : [
        // Offered once the shares are known; without them nobody can tell who sees a place.
        ...(shares.data.value
          ? [
              {
                key: "visibility",
                label: t("locations.filter.visibility"),
                options: (["all", "selected", "gm"] as const).map((value) => ({ value, label: t(`common.visibility.${value}.label`) })),
              },
            ]
          : []),
        { key: "status", label: t("locations.filter.status"), options: [{ value: "archived", label: t("locations.filter.archived") }] },
      ]),
]);

const columns = computed<TableColumn[]>(() => [
  { key: "name", label: t("locations.columns.name"), width: "40%" },
  { key: "type", label: t("locations.columns.type") },
  { key: "accessibility", label: t("locations.columns.accessibility") },
  ...(player.value ? [] : [{ key: "visibility", label: t("locations.columns.visibility") }]),
]);

const params = computed(() => ({ campaign: segment.value ?? "" }));
const viewRoute = (place: { id: string }) => ({
  name: player.value ? "player-locations-location" : "campaign-locations-location",
  params: { ...params.value, location: toRefSegment(place.id) },
  query: route.query,
});
const editRoute = (place: { id: string }) => ({
  name: "campaign-locations-edit",
  params: { ...params.value, location: toRefSegment(place.id) },
  query: route.query,
});
const entryRoute = useEntryRoute(viewRoute, editRoute);
/** A new place inside this one; the editor picks the kind of the next level. */
const insideRoute = (place: { id: string }) => ({
  name: "campaign-locations-new",
  params: params.value,
  query: { in: toRefSegment(place.id) },
});
const breadcrumb = computed(() => [
  { label: campaign.value?.name ?? "", to: campaign.value ? campaignHomePath(campaign.value) : "/dashboard" },
  { label: t("locations.title") },
]);

const failure = ref("");
const busy = ref(false);
const refresh = () => queryClient.invalidateQueries({ queryKey: campaignKey(campaignId.value ?? "", "locations") });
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

const archiveMutation = useMutation({ mutationFn: (args: Parameters<typeof archiveLocation>) => archiveLocation(...args) });
const restoreMutation = useMutation({ mutationFn: (args: Parameters<typeof restoreLocation>) => restoreLocation(...args) });

function restore(place: { id: string; name: string }, assetVersion: number, id: string): Promise<void> {
  return run(async () => {
    await restoreMutation.mutateAsync([id, place.id, assetVersion]);
    toast.show(t("locations.toast.restored", { name: place.name }));
  });
}

type FullRow = Extract<LocationListItem, { view: "FULL" }>;
const archiving = ref<FullRow | null>(null);
const archiveOpen = computed({
  get: () => archiving.value !== null,
  set: (open) => {
    if (!open && !busy.value) archiving.value = null;
  },
});
async function confirmArchive(): Promise<void> {
  const place = archiving.value;
  const id = campaignId.value;
  if (!place || !id) return;
  // Archiving ends the place's share, and restoring doesn't bring it back: the toast says so.
  const visibility = visibilityOf(place);
  const shared = visibility === "all" || visibility === "selected";
  await run(async () => {
    const done = await archiveMutation.mutateAsync([id, place.id, place.assetVersion]);
    toast.show(t(shared ? "locations.toast.archivedShareEnded" : "locations.toast.archived", { name: place.name }), {
      action: { label: t("common.actions.undo"), run: () => restore(place, done.assetVersion, id) },
    });
  });
  archiving.value = null;
}

function menu(place: LocationListItem): DropdownItem[] {
  const head: DropdownItem[] = [
    { label: t("locations.actions.view"), icon: "aktion-ansehen", to: viewRoute(place) },
    ...pinAction.menuItems(place), ...publishAction.menuItems(place),
  ];
  const id = campaignId.value;
  if (place.view !== "FULL" || !writable.value || !id) return head;
  if (place.status === "ARCHIVED") {
    return can("locations.restore")
      ? [...head, { label: t("locations.actions.restore"), icon: "ui-refresh", action: () => void restore(place, place.assetVersion, id) }]
      : head;
  }
  return [
    ...head,
    ...(can("locations.update") ? [{ label: t("locations.actions.edit"), icon: "aktion-bearbeiten" as const, to: editRoute(place) }] : []),
    // Rooms and sub-areas are the deepest level: nothing lies inside them.
    ...(can("locations.create") && LOCATION_TYPE_LEVELS[place.type] < MAX_LEVEL
      ? [{ label: t("locations.actions.addInside"), icon: "aktion-hinzufuegen" as const, to: insideRoute(place) }]
      : []),
    ...(can("locations.delete")
      ? [{ divider: true } as const, { label: t("locations.actions.archive"), icon: "orig-truhe" as const, danger: true, action: () => (archiving.value = place) }]
      : []),
  ];
}

const importMenu = useImportMenu("locations");
</script>

<template>
  <ListPageHeader
    v-bind="importMenu"
    :title="t('locations.title')"
    icon="nav-orte"
    :subtitle="player ? t('locations.playerSubtitle') : t('locations.subtitle')"
    :breadcrumb="breadcrumb"
    :create-label="writable && can('locations.create') ? t('locations.create') : undefined"
    :create-to="{ name: 'campaign-locations-new', params, query: route.query }"
  />

  <LocationsTabs />
  <CampaignReadOnlyNote
    v-if="!player"
    class="mb-4"
  />
  <ListToolbar
    v-model:query="term"
    v-model:active="active"
    :placeholder="t('locations.search.placeholder')"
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
    v-if="places.isError.value"
    tone="danger"
  >
    {{ t(errorMessageKey(places.error.value)) }}
  </InfoNote>
  <template v-else>
    <ResultBar
      v-if="!places.isPending.value && total > 0"
      :text="filtered ? t('locations.shown', { count: shown, total }) : t('locations.count', total, { count: total })"
    />
    <DataTable
      :columns="columns"
      :rows="rows"
      :row-to="entryRoute"
      :caption="t('locations.caption')"
      :loading="places.isPending.value"
    >
      <template #cell-name="{ row }">
        <div
          class="flex min-w-0 items-start gap-2.5"
          :style="{ paddingInlineStart: `${row.depth * 1.5}rem` }"
          :class="row.context && 'opacity-60'"
        >
          <span
            v-if="row.depth"
            class="mt-1 h-4 w-3 shrink-0 border-b border-l border-ink-3"
            aria-hidden="true"
          />
          <Icon
            :name="LOCATION_TYPE_LOOK[row.type].icon"
            :size="24"
            class="mt-0.5 shrink-0 text-earth"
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
          </div>
        </div>
      </template>
      <template #cell-type="{ row }">
        <Badge :tone="LOCATION_TYPE_LOOK[row.type].tone">
          {{ t(`locations.types.${row.type}`) }}
        </Badge>
      </template>
      <template #cell-accessibility="{ row }">
        <div class="flex flex-col items-start gap-1">
          <span class="inline-flex items-center gap-1.5 whitespace-nowrap">
            <Icon
              :name="LOCATION_ACCESSIBILITY_LOOK[row.accessibility].icon"
              :size="16"
            />
            {{ t(`locations.accessibility.${row.accessibility}`) }}
          </span>
          <Badge
            v-if="row.condition !== 'INTACT'"
            :tone="LOCATION_CONDITION_TONE[row.condition]"
          >
            {{ t(`locations.conditions.${row.condition}`) }}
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
        <div
          class="flex gap-3"
          :style="{ paddingInlineStart: `${Math.min(row.depth, 3) * 0.75}rem` }"
          :class="row.context && 'opacity-60'"
        >
          <Icon
            :name="LOCATION_TYPE_LOOK[row.type].icon"
            :size="28"
            class="mt-0.5 shrink-0 text-earth"
          />
          <div class="min-w-0 flex-1">
            <p class="name-link text-[1.125rem] leading-tight">
              {{ row.name }}
            </p>
            <p
              v-if="row.epithet"
              class="text-[0.875rem] text-ink-2 italic"
            >
              {{ row.epithet }}
            </p>
            <div class="mt-1.5 flex flex-wrap items-center gap-2">
              <Badge :tone="LOCATION_TYPE_LOOK[row.type].tone">
                {{ t(`locations.types.${row.type}`) }}
              </Badge>
              <span class="meta inline-flex items-center gap-1">
                <Icon
                  :name="LOCATION_ACCESSIBILITY_LOOK[row.accessibility].icon"
                  :size="16"
                />
                {{ t(`locations.accessibility.${row.accessibility}`) }}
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
          :label="t('locations.actions.menu', { name: row.name })"
        />
      </template>
      <template #empty>
        <EmptyState
          v-if="filtered"
          compact
          icon="aktion-suchen"
          :text="t('locations.emptyFilter')"
        />
        <EmptyState
          v-else
          icon="nav-orte"
          :text="archived ? t('locations.emptyArchived') : player ? t('locations.emptyPlayer') : t('locations.empty')"
        >
          <template
            v-if="writable && !archived && can('locations.create')"
            #action
          >
            <BaseButton
              icon="aktion-hinzufuegen"
              :to="{ name: 'campaign-locations-new', params, query: route.query }"
            >
              {{ t("locations.create") }}
            </BaseButton>
          </template>
        </EmptyState>
      </template>
    </DataTable>
  </template>

  <ModalDialog
    v-model="archiveOpen"
    :title="t('locations.archive.title')"
    :busy="busy"
  >
    <p>{{ t("locations.archive.text", { name: archiving?.name ?? "" }) }}</p>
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
        {{ t("locations.archive.confirm") }}
      </BaseButton>
    </template>
  </ModalDialog>

  <RouterView :key="$route.fullPath" />
</template>
