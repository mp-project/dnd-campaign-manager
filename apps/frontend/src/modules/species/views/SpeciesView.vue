<script setup lang="ts">
/**
 * The species of the campaign's catalog, all of them its own (the ruleset's official ones are
 * copies too). Game master and editors (`/k/<campaign>/kompendium/spezies`) see every one with its
 * release and status, release species to players, copy any species with its variants into a new
 * draft and archive/restore them. Players (`…/spiel/kompendium/spezies`) see the player view
 * of what they may read. A row opens the species dialog (`…/:species`). Search and filters ask the
 * server; ordered by code. The page is called by the edition's term (2014 "Volk").
 */
import { toRefSegment } from "@dnd/contracts";
import { useMutation, useQueries, useQueryClient } from "@tanstack/vue-query";
import { computed, ref } from "vue";
import { useRoute, useRouter } from "vue-router";

import BaseButton from "@/components/base/BaseButton.vue";
import DropdownMenu, { type DropdownItem } from "@/components/base/DropdownMenu.vue";
import Icon from "@/components/base/Icon.vue";
import StatusBadge from "@/components/base/StatusBadge.vue";
import ModalDialog from "@/components/content/ModalDialog.vue";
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
import { useCampaignInfiniteQuery } from "@/core/campaign/campaignQuery";
import { useCan } from "@/core/permissions/useCan";
import { useSettledTerm } from "@/core/search/settledTerm";
import { usePinAction } from "@/core/content/pinAction";
import { useToast } from "@/core/ui/toast";
import { focusFieldState } from "@/core/ui/editorFocus";
import MediaImage from "@/modules/media/components/MediaImage.vue";
import { assetCoversQuery } from "@/modules/media/queries";
import CampaignReadOnlyNote from "@/modules/campaigns/components/CampaignReadOnlyNote.vue";
import { usePublishAction } from "@/modules/marketplace/publishAction";
import OriginBadge from "@/modules/import-export/components/OriginBadge.vue";
import { useContentOrigins } from "@/modules/import-export/origins";
import ContentLanguageSwitch from "@/modules/campaign-settings/components/ContentLanguageSwitch.vue";
import { useLanguageFilter } from "@/modules/campaign-settings/contentLanguage";
import { useLibraryRulesets } from "@/core/campaign/libraryRulesets";

import {
  archiveSpecies,
  forkSpecies,
  restoreSpecies,
  setSpeciesReleased,
  type SpeciesCatalogFilter,
  type SpeciesListItem,
} from "../api";
import { CREATURE_TYPES, SPECIES_SIZES, useSpeciesFormat } from "../format";
import { speciesListQuery } from "../queries";
import { useSpeciesI18n } from "../i18n";

const { t } = useSpeciesI18n();
// The library keeps no players: nothing of it is released.
const { inLibrary } = useLibraryRulesets();
const errorText = useErrorText();
const format = useSpeciesFormat();
const toast = useToast();
const pinAction = usePinAction("SPECIES");
const publishAction = usePublishAction();
const route = useRoute();
const router = useRouter();
const queryClient = useQueryClient();
const { can } = useCan();
const { campaign, campaignId, segment } = useCurrentCampaign();
/** "Spezies", or "Völker" for 2014 rulesets. */
const title = computed(() => t("species.nav.species"));

const player = computed(() => route.meta.area === "player");
const writable = computed(() => !player.value && !campaign.value?.readOnly);

const term = ref("");
const search = useSettledTerm(term);
/** Chosen filter values per filter key (`ListToolbar`). */
const active = ref<Record<string, string[]>>({});
const languages = useLanguageFilter(campaignId);
const chosen = <T extends string>(key: string) => (active.value[key] ?? []) as T[];

type Size = (typeof SPECIES_SIZES)[number];
type CreatureType = (typeof CREATURE_TYPES)[number];
const filter = computed<SpeciesCatalogFilter & { archived?: boolean }>(() => {
  const size = chosen<Size>("size");
  const creatureType = chosen<CreatureType>("creatureType");
  return {
    ...(search.value ? { search: search.value } : {}),
    ...(size.length ? { size } : {}),
    ...(creatureType.length ? { creatureType } : {}),
    ...(chosen("status").includes("archived") ? { archived: true } : {}),
    ...languages.query.value,
  };
});
const speciesList = useCampaignInfiniteQuery(campaignId, (id) => speciesListQuery(id, filter.value), () => languages.ready.value);
/** Where taken-over content came from (official or a marketplace package), marked beside its name. */
const origins = useContentOrigins(campaignId, () => (speciesList.data.value?.pages ?? []).flatMap((page) => page.data.map((row) => row.assetId)));
const rows = computed<SpeciesListItem[]>(() => speciesList.data.value?.pages.flatMap((page) => page.data) ?? []);
const filtered = computed(() => !!search.value || Object.values(active.value).some((values) => values.length > 0) || languages.narrowed.value);
/** The cover pictures, one request per loaded page. */
const coverPages = useQueries({
  queries: computed(() =>
    campaignId.value
      ? (speciesList.data.value?.pages ?? []).map((page) => assetCoversQuery(campaignId.value!, page.data.map((row) => row.assetId)))
      : [],
  ),
});
const coverOf = (row: SpeciesListItem) => {
  for (const page of coverPages.value) {
    const cover = page.data?.get(row.assetId);
    if (cover) return cover;
  }
  return null;
};
const filters = computed(() => [
  { key: "size", label: t("species.filter.size"), options: SPECIES_SIZES.map((value) => ({ value, label: format.size(value) })) },
  { key: "creatureType", label: t("species.filter.creatureType"), options: CREATURE_TYPES.map((value) => ({ value, label: format.creatureType(value) })) },
  ...(player.value ? [] : [{ key: "status", label: t("species.filter.status"), options: [{ value: "archived", label: t("species.filter.archived") }] }]),
]);

const columns = computed<TableColumn[]>(() => [
  { key: "name", label: t("species.columns.name"), width: "34%" },
  { key: "creatureType", label: t("species.columns.creatureType") },
  { key: "size", label: t("species.columns.size") },
  { key: "speed", label: t("species.columns.speed") },
  ...(player.value ? [] : [{ key: "visibility", label: t("species.columns.visibility") }]),
]);

const params = computed(() => ({ campaign: segment.value ?? "" }));
const viewRoute = (species: SpeciesListItem) => ({
  name: player.value ? "player-species-species" : "campaign-species-species",
  params: { ...params.value, species: toRefSegment(species.id) },
  query: route.query,
});
const editRoute = (species: { id: string }) => ({
  name: "campaign-species-edit",
  params: { ...params.value, species: toRefSegment(species.id) },
  query: route.query,
});
const breadcrumb = computed(() => [
  { label: campaign.value?.name ?? "", to: campaign.value ? campaignHomePath(campaign.value) : "/dashboard" },
  { label: title.value },
]);

const sizesOf = (row: SpeciesListItem) => format.sizes(row.sizes.map((size, index) => ({ size, isDefault: false, displayOrder: index })));
const speedOf = (row: SpeciesListItem) => (row.speed ? format.feet(row.speed) : "–");

const failure = ref("");
const refresh = () => queryClient.invalidateQueries({ queryKey: campaignKey(campaignId.value ?? "", "species") });
const busy = ref(false);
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

const releaseMutation = useMutation({ mutationFn: (args: Parameters<typeof setSpeciesReleased>) => setSpeciesReleased(...args) });
const forkMutation = useMutation({ mutationFn: (args: Parameters<typeof forkSpecies>) => forkSpecies(...args) });
const archiveMutation = useMutation({ mutationFn: (args: Parameters<typeof archiveSpecies>) => archiveSpecies(...args) });
const restoreMutation = useMutation({ mutationFn: (args: Parameters<typeof restoreSpecies>) => restoreSpecies(...args) });

type FullSpecies = Extract<SpeciesListItem, { view: "FULL" }>;

function release(species: FullSpecies, released: boolean, id: string): Promise<void> {
  return run(async () => {
    await releaseMutation.mutateAsync([id, species, released]);
    toast.show(t(released ? "species.toast.released" : "species.toast.withdrawn", { name: species.name }));
  });
}
function restore(species: { id: string; name: string }, assetVersion: number, id: string): Promise<void> {
  return run(async () => {
    await restoreMutation.mutateAsync([id, species.id, assetVersion]);
    toast.show(t("species.toast.restored", { name: species.name }));
  });
}

const archiving = ref<FullSpecies | null>(null);
const archiveOpen = computed({
  get: () => archiving.value !== null,
  set: (open) => {
    if (!open) archiving.value = null;
  },
});
async function confirmArchive(): Promise<void> {
  const species = archiving.value;
  const id = campaignId.value;
  if (!species || !id) return;
  archiving.value = null;
  await run(async () => {
    const archived = await archiveMutation.mutateAsync([id, species.id, species.assetVersion]);
    toast.show(t("species.toast.archived", { name: species.name }), {
      action: { label: t("common.actions.undo"), run: () => restore(species, archived.assetVersion, id) },
    });
  });
}

function menu(species: SpeciesListItem): DropdownItem[] {
  const view: DropdownItem = { label: t("species.actions.view"), icon: "aktion-ansehen", to: viewRoute(species) };
  // Pinning comes right after looking: it keeps the content open beside the work.
  const head: DropdownItem[] = [view, ...pinAction.menuItems(species), ...publishAction.menuItems(species)];
  const id = campaignId.value;
  if (species.view !== "FULL" || !writable.value || !id) return head;
  if (species.status === "ARCHIVED") {
    return can("species.restore")
      ? [...head, { label: t("species.actions.restore"), icon: "ui-refresh", action: () => void restore(species, species.assetVersion, id) }]
      : head;
  }
  return [
    ...head,
    ...(can("species.update") ? [{ label: t("species.actions.edit"), icon: "aktion-bearbeiten" as const, to: editRoute(species) }] : []),
    ...(can("species.update") && !inLibrary()
      ? [
          species.releasedToPlayers
            ? { label: t("species.actions.withdraw"), icon: "ui-eye-off" as const, action: () => void release(species, false, id) }
            : { label: t("species.actions.release"), icon: "ui-eye" as const, action: () => void release(species, true, id) },
        ]
      : []),
    ...(can("species.fork")
      ? [
          {
            label: t("species.actions.fork"),
            icon: "ui-file" as const,
            action: () =>
              void run(async () => {
                const copy = await forkMutation.mutateAsync([id, species.id]);
                toast.show(t("species.toast.forked", { name: copy.name }));
                // The copy is a draft to change: its editor opens with the name ready to type over.
                await router.push({ ...editRoute(copy), state: focusFieldState() });
              }),
          },
        ]
      : []),
    ...(can("species.delete")
      ? [{ divider: true } as const, { label: t("species.actions.archive"), icon: "orig-truhe" as const, danger: true, action: () => (archiving.value = species) }]
      : []),
  ];
}

/** Who sees the species: every player once released. */
const visibilityOf = (species: FullSpecies) => (species.releasedToPlayers ? ("all" as const) : ("gm" as const));
</script>

<template>
  <ListPageHeader
    :title="title"
    icon="nav-spezies"
    :subtitle="player ? t('species.playerSubtitle') : t('species.subtitle')"
    :breadcrumb="breadcrumb"
    :create-label="writable && can('species.create') ? t('species.create') : undefined"
    :create-to="{ name: 'campaign-species-new', params, query: route.query }"
  />

  <CampaignReadOnlyNote
    v-if="!player"
    class="mb-4"
  />
  <ListToolbar
    v-model:query="term"
    v-model:active="active"
    :placeholder="t('species.search.placeholder')"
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
    v-if="speciesList.isError.value"
    tone="danger"
  >
    {{ t(errorMessageKey(speciesList.error.value)) }}
  </InfoNote>
  <template v-else>
    <ResultBar
      v-if="!speciesList.isPending.value"
      :text="speciesList.hasNextPage.value ? t('species.shown', rows.length, { count: rows.length }) : t('species.count', rows.length, { count: rows.length })"
    />
    <DataTable
      :columns="columns"
      :rows="rows"
      :row-to="viewRoute"
      :caption="t('species.caption')"
      :loading="speciesList.isPending.value"
    >
      <template #cell-name="{ row }">
        <div class="flex min-w-0 items-center gap-3">
          <MediaImage
            v-if="campaignId && coverOf(row)"
            :campaign-id="campaignId"
            :media-id="coverOf(row)!.mediaId"
            alt=""
            variant="thumbnail"
            class="size-14 shrink-0 rounded-control"
          />
          <span
            v-else
            class="flex size-14 shrink-0 items-center justify-center rounded-control bg-parchment-sunk text-brand"
          >
            <Icon
              name="nav-spezies"
              :size="24"
            />
          </span>
          <div class="min-w-0">
            <RouterLink
              :to="viewRoute(row)"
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
              v-if="row.summary"
              class="line-clamp-2 text-[0.875rem] leading-snug text-ink-2"
            >
              {{ row.summary }}
            </p>
          </div>
        </div>
      </template>
      <template #cell-creatureType="{ row }">
        {{ format.creatureType(row.creatureType) }}
      </template>
      <template #cell-size="{ row }">
        {{ sizesOf(row) }}
      </template>
      <template #cell-speed="{ row }">
        <span class="num whitespace-nowrap">{{ speedOf(row) }}</span>
      </template>
      <template #cell-visibility="{ row }">
        <div
          v-if="row.view === 'FULL'"
          class="flex flex-col items-start gap-1"
        >
          <VisibilityLabel
            :value="visibilityOf(row)"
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
      <template #actions="{ row }">
        <DropdownMenu
          :items="menu(row)"
          :label="t('species.actions.menu', { name: row.name })"
        />
      </template>
      <template #mobile="{ row }">
        <div class="flex items-start gap-3">
          <MediaImage
            v-if="campaignId && coverOf(row)"
            :campaign-id="campaignId"
            :media-id="coverOf(row)!.mediaId"
            alt=""
            variant="thumbnail"
            class="size-16 shrink-0 rounded-control"
          />
          <span
            v-else
            class="flex size-16 shrink-0 items-center justify-center rounded-control bg-parchment-sunk text-brand"
          >
            <Icon
              name="nav-spezies"
              :size="28"
            />
          </span>
          <div class="min-w-0 flex-1">
            <RouterLink
              :to="viewRoute(row)"
              class="name-link text-[1.125rem] leading-tight"
            >
              {{ row.name }}
            </RouterLink>
            <OriginBadge
              v-if="origins.of(row.assetId)"
              class="ml-1.5 align-middle"
              :origin="origins.of(row.assetId)!"
            />
            <p
              v-if="row.summary"
              class="mt-0.5 line-clamp-2 text-ink-2"
            >
              {{ row.summary }}
            </p>
            <p class="meta mt-1">
              {{ format.creatureType(row.creatureType) }} · {{ sizesOf(row) }} · {{ speedOf(row) }}
            </p>
            <StatusBadge
              v-if="row.view === 'FULL' && row.status !== 'ACTIVE'"
              :status="row.status"
              class="mt-1"
            />
          </div>
          <DropdownMenu
            :items="menu(row)"
            :label="t('species.actions.menu', { name: row.name })"
            class="-mt-2 -mr-2"
          />
        </div>
      </template>
      <template #empty>
        <EmptyState
          v-if="filtered"
          compact
          icon="aktion-suchen"
          :text="t('species.emptyFilter')"
        />
        <EmptyState
          v-else
          icon="nav-spezies"
          :text="player ? t('species.emptyPlayer') : t('species.empty')"
        >
          <template
            v-if="writable && can('species.create')"
            #action
          >
            <BaseButton
              icon="aktion-hinzufuegen"
              :to="{ name: 'campaign-species-new', params, query: route.query }"
            >
              {{ t("species.create") }}
            </BaseButton>
          </template>
        </EmptyState>
      </template>
    </DataTable>
    <div
      v-if="speciesList.hasNextPage.value"
      class="mt-4 flex justify-center"
    >
      <BaseButton
        :loading="speciesList.isFetchingNextPage.value"
        @click="speciesList.fetchNextPage()"
      >
        {{ t("species.loadMore") }}
      </BaseButton>
    </div>
  </template>

  <ModalDialog
    v-model="archiveOpen"
    :title="t('species.archive.title')"
    :busy="busy"
  >
    <p>{{ t("species.archive.text", { name: archiving?.name ?? "" }) }}</p>
    <template #footer>
      <BaseButton @click="archiving = null">
        {{ t("common.actions.cancel") }}
      </BaseButton>
      <BaseButton
        variant="danger"
        icon="orig-truhe"
        @click="confirmArchive"
      >
        {{ t("species.archive.confirm") }}
      </BaseButton>
    </template>
  </ModalDialog>

  <RouterView :key="$route.fullPath" />
</template>
