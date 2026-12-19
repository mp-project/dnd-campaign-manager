<script setup lang="ts">
/**
 * The items of the campaign's catalog, all of them its own (the ruleset's official ones are copies
 * too). Game master and editors (`/k/<campaign>/kompendium/gegenstaende`) see every one with its
 * release and status, release items to players, copy any item into a new draft and archive/restore
 * them. Players (`…/spiel/kompendium/gegenstaende`) see the player view of what they may
 * read. A row opens the item dialog (`…/:item`). Search and filters ask the server.
 */
import { toRefSegment } from "@dnd/contracts";
import { useMutation, useQueries, useQuery, useQueryClient } from "@tanstack/vue-query";
import { computed, ref } from "vue";
import { useRoute, useRouter } from "vue-router";

import Badge from "@/components/base/Badge.vue";
import BaseButton from "@/components/base/BaseButton.vue";
import Icon from "@/components/base/Icon.vue";
import DropdownMenu, { type DropdownItem } from "@/components/base/DropdownMenu.vue";
import StatusBadge from "@/components/base/StatusBadge.vue";
import ModalDialog from "@/components/content/ModalDialog.vue";
import DataTable, { type TableColumn } from "@/components/data/DataTable.vue";
import VisibilityLabel from "@/components/data/VisibilityLabel.vue";
import EmptyState from "@/components/page/EmptyState.vue";
import InfoNote from "@/components/page/InfoNote.vue";
import ListPageHeader from "@/components/page/ListPageHeader.vue";
import ListToolbar from "@/components/page/ListToolbar.vue";
import ResultBar from "@/components/page/ResultBar.vue";
import { blockingUsagesOf, errorMessageKey, hiddenUsagesOf, isApiError } from "@/core/api/errors";
import { useErrorText } from "@/core/api/errorText";
import { campaignKey } from "@/core/api/queryClient";
import { campaignHomePath, useCurrentCampaign } from "@/core/campaign/campaign";
import { useCampaignInfiniteQuery } from "@/core/campaign/campaignQuery";
import MediaImage from "@/modules/media/components/MediaImage.vue";
import { assetCoversQuery } from "@/modules/media/queries";
import { usePinAction } from "@/core/content/pinAction";
import { useAppI18n } from "@/core/i18n";
import { useFormat } from "@/core/i18n/format";
import { useCan } from "@/core/permissions/useCan";
import { useSettledTerm } from "@/core/search/settledTerm";
import { useToast } from "@/core/ui/toast";
import ContentLanguageSwitch from "@/modules/campaign-settings/components/ContentLanguageSwitch.vue";
import { useLanguageFilter } from "@/modules/campaign-settings/contentLanguage";
import { focusFieldState } from "@/core/ui/editorFocus";
import CampaignReadOnlyNote from "@/modules/campaigns/components/CampaignReadOnlyNote.vue";

import { archiveItem, forkItem, type ItemCatalogFilter, type ItemListItem, restoreItem, setItemReleased } from "../api";
import { useItemFormat } from "../format";
import { ATTUNEMENT_LABEL, ATTUNEMENT_REQUIRED, ITEM_CATEGORIES, ITEM_CATEGORY_LOOK, ITEM_RARITIES, ITEM_RARITY_TONE } from "../model";
import { itemsQuery } from "../queries";
import { rulesetsQuery } from "@/modules/campaigns/queries";
import { useImportMenu } from "@/modules/import-export/importEntry";
import { usePublishAction } from "@/modules/marketplace/publishAction";
import OriginBadge from "@/modules/import-export/components/OriginBadge.vue";
import { useContentOrigins } from "@/modules/import-export/origins";

const { t } = useAppI18n();
const { list: formatList } = useFormat();
const errorText = useErrorText();
const toast = useToast();
const pinAction = usePinAction("ITEM");
const publishAction = usePublishAction();
const route = useRoute();
const router = useRouter();
const queryClient = useQueryClient();
const { can } = useCan();
const format = useItemFormat();
const { campaign, campaignId, segment } = useCurrentCampaign();

const player = computed(() => route.meta.area === "player");
/** The account's library: nobody plays there, so no release to players; items name their rulesets. */
const library = computed(() => campaign.value?.kind === "LIBRARY");
const rulesets = useQuery({ ...rulesetsQuery, enabled: library });
const rulesetNames = (ids: readonly string[]) =>
  ids.map((id) => rulesets.data.value?.data.find((ruleset) => ruleset.id === id)?.name ?? "").filter(Boolean);
const writable = computed(() => !player.value && !campaign.value?.readOnly);

const term = ref("");
const search = useSettledTerm(term);
/** Chosen filter values per filter key (`ListToolbar`). */
const active = ref<Record<string, string[]>>({});
const languages = useLanguageFilter(campaignId);
const chosen = <T extends string>(key: string) => (active.value[key] ?? []) as T[];

const filter = computed<ItemCatalogFilter & { archived?: boolean }>(() => {
  const category = chosen<NonNullable<ItemCatalogFilter["category"]>[number]>("category");
  const rarity = chosen<NonNullable<ItemCatalogFilter["rarity"]>[number]>("rarity");
  const attunement = chosen<NonNullable<ItemCatalogFilter["attunement"]>[number]>("attunement");
  return {
    ...(search.value ? { search: search.value } : {}),
    ...(category.length ? { category } : {}),
    ...(rarity.length ? { rarity } : {}),
    ...(attunement.length ? { attunement } : {}),
    ...(chosen("status").includes("archived") ? { archived: true } : {}),
    ...languages.query.value,
  };
});
const items = useCampaignInfiniteQuery(campaignId, (id) => itemsQuery(id, filter.value), () => languages.ready.value);
/** Where taken-over content came from (official or a marketplace package), marked beside its name. */
const origins = useContentOrigins(campaignId, () => (items.data.value?.pages ?? []).flatMap((page) => page.data.map((row) => row.assetId)));
const rows = computed<ItemListItem[]>(() => items.data.value?.pages.flatMap((page) => page.data) ?? []);
const filtered = computed(() => !!search.value || Object.values(active.value).some((values) => values.length > 0) || languages.narrowed.value);
/** The cover pictures, one request per loaded page (a page is within the route's limit). */
const coverPages = useQueries({
  queries: computed(() =>
    campaignId.value
      ? (items.data.value?.pages ?? []).map((page) => assetCoversQuery(campaignId.value!, page.data.map((row) => row.assetId)))
      : [],
  ),
});
const coverOf = (row: ItemListItem) => {
  for (const page of coverPages.value) {
    const cover = page.data?.get(row.assetId);
    if (cover) return cover;
  }
  return null;
};

// i18n-dynamic: items.categories.*, items.rarities.*
const filters = computed(() => [
  { key: "category", label: t("items.filter.category"), options: ITEM_CATEGORIES.map((value) => ({ value, label: t(`items.categories.${value}`) })) },
  { key: "rarity", label: t("items.filter.rarity"), options: ITEM_RARITIES.map((value) => ({ value, label: t(`items.rarities.${value}`) })) },
  { key: "attunement", label: t("items.filter.attunement"), options: [{ value: ATTUNEMENT_REQUIRED, label: t(ATTUNEMENT_LABEL) }] },
  ...(player.value ? [] : [{ key: "status", label: t("items.filter.status"), options: [{ value: "archived", label: t("items.filter.archived") }] }]),
]);

const columns = computed<TableColumn[]>(() => [
  { key: "name", label: t("items.columns.name"), width: "28%" },
  { key: "category", label: t("items.columns.category") },
  { key: "rarity", label: t("items.columns.rarity") },
  // Only on wide screens: below that the table would scroll; the filter and the dialog still show it.
  { key: "attunement", label: t("items.columns.attunement"), class: "hidden 2xl:table-cell" },
  { key: "cost", label: t("items.columns.cost") },
  ...(library.value
    ? [{ key: "rulesets", label: t("items.columns.rulesets") }]
    : player.value
      ? []
      : [{ key: "visibility", label: t("items.columns.visibility") }]),
]);

const params = computed(() => ({ campaign: segment.value ?? "" }));
const viewRoute = (item: ItemListItem) => ({
  name: player.value ? "player-items-item" : "campaign-items-item",
  params: { ...params.value, item: toRefSegment(item.id) },
  query: route.query,
});
const editRoute = (item: { id: string }) => ({
  name: "campaign-items-edit",
  params: { ...params.value, item: toRefSegment(item.id) },
  query: route.query,
});
const breadcrumb = computed(() => [
  { label: campaign.value?.name ?? "", to: campaign.value ? campaignHomePath(campaign.value) : "/dashboard" },
  { label: t("items.title") },
]);

const failure = ref("");
/** How many copies keep the item from being archived (409 `itemHeld`); 0 otherwise. */
function heldCopiesOf(error: unknown): number {
  if (!isApiError(error) || error.status !== 409) return 0;
  const details = error.details as { reason?: unknown; instances?: unknown } | null;
  return details?.reason === "itemHeld" && typeof details.instances === "number" ? details.instances : 0;
}
const refresh = () => queryClient.invalidateQueries({ queryKey: campaignKey(campaignId.value ?? "", "items") });
const busy = ref(false);
async function run(work: () => Promise<unknown>): Promise<void> {
  failure.value = "";
  busy.value = true;
  try {
    await work();
  } catch (error) {
    // Copies nobody holds have no name to give: the count says what blocks archiving.
    const held = heldCopiesOf(error);
    failure.value = held && !blockingUsagesOf(error).length && !hiddenUsagesOf(error) ? t("items.archive.held", held, { count: held }) : errorText(error);
  } finally {
    busy.value = false;
    await refresh();
  }
}

const releaseMutation = useMutation({ mutationFn: (args: Parameters<typeof setItemReleased>) => setItemReleased(...args) });
const forkMutation = useMutation({ mutationFn: (args: Parameters<typeof forkItem>) => forkItem(...args) });
const archiveMutation = useMutation({ mutationFn: (args: Parameters<typeof archiveItem>) => archiveItem(...args) });
const restoreMutation = useMutation({ mutationFn: (args: Parameters<typeof restoreItem>) => restoreItem(...args) });

function release(item: Extract<ItemListItem, { view: "FULL" }>, released: boolean, id: string): Promise<void> {
  return run(async () => {
    await releaseMutation.mutateAsync([id, item, released]);
    toast.show(t(released ? "items.toast.released" : "items.toast.withdrawn", { name: item.name }));
  });
}
function restore(item: { id: string; name: string }, assetVersion: number, id: string): Promise<void> {
  return run(async () => {
    await restoreMutation.mutateAsync([id, item.id, assetVersion]);
    toast.show(t("items.toast.restored", { name: item.name }));
  });
}

const archiving = ref<Extract<ItemListItem, { view: "FULL" }> | null>(null);
const archiveOpen = computed({
  get: () => archiving.value !== null,
  set: (open) => {
    if (!open) archiving.value = null;
  },
});
async function confirmArchive(): Promise<void> {
  const item = archiving.value;
  const id = campaignId.value;
  if (!item || !id) return;
  archiving.value = null;
  await run(async () => {
    const archived = await archiveMutation.mutateAsync([id, item.id, item.assetVersion]);
    toast.show(t("items.toast.archived", { name: item.name }), {
      action: { label: t("common.actions.undo"), run: () => restore(item, archived.assetVersion, id) },
    });
  });
}

function menu(item: ItemListItem): DropdownItem[] {
  const view: DropdownItem = { label: t("items.actions.view"), icon: "aktion-ansehen", to: viewRoute(item) };
  // Pinning comes right after looking: it keeps the content open beside the work.
  const head: DropdownItem[] = [view, ...pinAction.menuItems(item), ...publishAction.menuItems(item)];
  const id = campaignId.value;
  if (item.view !== "FULL" || !writable.value || !id) return head;
  if (item.status === "ARCHIVED") {
    return can("items.restore")
      ? [...head, { label: t("items.actions.restore"), icon: "ui-refresh", action: () => void restore(item, item.assetVersion, id) }]
      : head;
  }
  return [
    ...head,
    ...(can("items.update")
      ? [{ label: t("items.actions.edit"), icon: "aktion-bearbeiten" as const, to: editRoute(item) }]
      : []),
    ...(can("items.update") && !library.value
      ? [
          item.releasedToPlayers
            ? { label: t("items.actions.withdraw"), icon: "ui-eye-off" as const, action: () => void release(item, false, id) }
            : { label: t("items.actions.release"), icon: "ui-eye" as const, action: () => void release(item, true, id) },
        ]
      : []),
    ...(can("items.fork")
      ? [
          {
            label: t("items.actions.fork"),
            icon: "ui-file" as const,
            action: () =>
              void run(async () => {
                const copy = await forkMutation.mutateAsync([id, item.id]);
                toast.show(t("items.toast.forked", { name: copy.name }));
                // The copy is a draft to change: its editor opens with the name ready to type over.
                await router.push({ ...editRoute(copy), state: focusFieldState() });
              }),
          },
        ]
      : []),
    ...(can("items.delete")
      ? [{ divider: true } as const, { label: t("items.actions.archive"), icon: "orig-truhe" as const, danger: true, action: () => (archiving.value = item) }]
      : []),
  ];
}

/** Who sees the item: every player once released. */
const visibilityOf = (item: Extract<ItemListItem, { view: "FULL" }>) => (item.releasedToPlayers ? ("all" as const) : ("gm" as const));

const importMenu = useImportMenu("items");
</script>

<template>
  <ListPageHeader
    v-bind="importMenu"
    :title="t('items.title')"
    icon="nav-gegenstaende"
    :subtitle="library ? t('items.librarySubtitle') : player ? t('items.playerSubtitle') : t('items.subtitle')"
    :breadcrumb="breadcrumb"
    :create-label="writable && can('items.create') ? t('items.create') : undefined"
    :create-to="{ name: 'campaign-items-new', params, query: route.query }"
  />

  <CampaignReadOnlyNote
    v-if="!player"
    class="mb-4"
  />
  <ListToolbar
    v-model:query="term"
    v-model:active="active"
    :placeholder="t('items.search.placeholder')"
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
    v-if="items.isError.value"
    tone="danger"
  >
    {{ t(errorMessageKey(items.error.value)) }}
  </InfoNote>
  <template v-else>
    <ResultBar
      v-if="!items.isPending.value"
      :text="items.hasNextPage.value ? t('items.shown', rows.length, { count: rows.length }) : t('items.count', rows.length, { count: rows.length })"
    />
    <DataTable
      :columns="columns"
      :rows="rows"
      :row-to="viewRoute"
      :caption="library ? t('items.libraryCaption') : t('items.caption')"
      :loading="items.isPending.value"
    >
      <template #cell-name="{ row }">
        <div class="flex min-w-0 items-center gap-3">
          <MediaImage
            v-if="campaignId && coverOf(row)"
            :campaign-id="campaignId"
            :media-id="coverOf(row)!.mediaId"
            alt=""
            variant="thumbnail"
            fit="contain"
            class="size-14 shrink-0 rounded-control"
          />
          <span
            v-else
            class="flex size-14 shrink-0 items-center justify-center rounded-control bg-parchment-sunk text-gold"
          >
            <Icon
              :name="ITEM_CATEGORY_LOOK[row.category].icon"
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
      <template #cell-category="{ row }">
        <Badge :tone="ITEM_CATEGORY_LOOK[row.category].tone">
          {{ t(`items.categories.${row.category}`) }}
        </Badge>
      </template>
      <template #cell-rarity="{ row }">
        <Badge
          v-if="row.rarity"
          :tone="ITEM_RARITY_TONE[row.rarity]"
        >
          {{ t(`items.rarities.${row.rarity}`) }}
        </Badge>
        <span
          v-else
          class="text-ink-3"
        >–</span>
      </template>
      <template #cell-attunement="{ row }">
        <Badge
          v-if="row.attunementMode === ATTUNEMENT_REQUIRED"
          tone="outline"
          icon="ui-sparkle"
        >
          {{ t(ATTUNEMENT_LABEL) }}
        </Badge>
        <span
          v-else
          class="text-ink-3"
        >–</span>
      </template>
      <template #cell-cost="{ row }">
        <span
          v-if="format.cost(row)"
          class="num whitespace-nowrap"
        >{{ format.cost(row) }}</span>
        <span
          v-else
          class="text-ink-3"
        >–</span>
      </template>
      <template #cell-rulesets="{ row }">
        <div
          v-if="row.view === 'FULL'"
          class="flex flex-col items-start gap-1"
        >
          <span class="text-[0.8125rem] text-ink-2">{{
            row.rulesetPolicy === "NEUTRAL" ? t("items.rulesets.neutral") : formatList(rulesetNames(row.rulesetIds))
          }}</span>
          <StatusBadge
            v-if="row.status !== 'ACTIVE'"
            :status="row.status"
          />
        </div>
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
          :label="t('items.actions.menu', { name: row.name })"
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
            fit="contain"
            class="size-16 shrink-0 rounded-control"
          />
          <span
            v-else
            class="flex size-16 shrink-0 items-center justify-center rounded-control bg-parchment-sunk text-gold"
          >
            <Icon
              :name="ITEM_CATEGORY_LOOK[row.category].icon"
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
            <div class="mt-2 flex flex-wrap gap-1.5">
              <Badge :tone="ITEM_CATEGORY_LOOK[row.category].tone">
                {{ t(`items.categories.${row.category}`) }}
              </Badge>
              <Badge
                v-if="row.rarity"
                :tone="ITEM_RARITY_TONE[row.rarity]"
              >
                {{ t(`items.rarities.${row.rarity}`) }}
              </Badge>
              <Badge
                v-if="row.attunementMode === ATTUNEMENT_REQUIRED"
                tone="outline"
                icon="ui-sparkle"
              >
                {{ t(ATTUNEMENT_LABEL) }}
              </Badge>
              <StatusBadge
                v-if="row.view === 'FULL' && row.status !== 'ACTIVE'"
                :status="row.status"
              />
            </div>
          </div>
          <DropdownMenu
            :items="menu(row)"
            :label="t('items.actions.menu', { name: row.name })"
            class="-mt-2 -mr-2"
          />
        </div>
      </template>
      <template #empty>
        <EmptyState
          v-if="filtered"
          compact
          icon="aktion-suchen"
          :text="t('items.emptyFilter')"
        />
        <EmptyState
          v-else
          icon="nav-gegenstaende"
          :text="player ? t('items.emptyPlayer') : t('items.empty')"
        >
          <template
            v-if="writable && can('items.create')"
            #action
          >
            <BaseButton
              icon="aktion-hinzufuegen"
              :to="{ name: 'campaign-items-new', params, query: route.query }"
            >
              {{ t("items.create") }}
            </BaseButton>
          </template>
        </EmptyState>
      </template>
    </DataTable>
    <div
      v-if="items.hasNextPage.value"
      class="mt-4 flex justify-center"
    >
      <BaseButton
        :loading="items.isFetchingNextPage.value"
        @click="items.fetchNextPage()"
      >
        {{ t("items.loadMore") }}
      </BaseButton>
    </div>
  </template>

  <ModalDialog
    v-model="archiveOpen"
    :title="t('items.archive.title')"
    :busy="busy"
  >
    <p>{{ t("items.archive.text", { name: archiving?.name ?? "" }) }}</p>
    <template #footer>
      <BaseButton @click="archiving = null">
        {{ t("common.actions.cancel") }}
      </BaseButton>
      <BaseButton
        variant="danger"
        icon="orig-truhe"
        @click="confirmArchive"
      >
        {{ t("items.archive.confirm") }}
      </BaseButton>
    </template>
  </ModalDialog>

  <RouterView :key="$route.fullPath" />
</template>
