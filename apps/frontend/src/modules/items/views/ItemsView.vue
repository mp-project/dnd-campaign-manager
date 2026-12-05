<script setup lang="ts">
/**
 * The items of the campaign's catalog: global items for its ruleset and its own ones. Game master
 * and editors (`/k/<campaign>/kompendium/gegenstaende`) see every one with its source, release and
 * status, release custom items to players, copy any item into a custom draft and archive/restore
 * their own. Players (`…/spiel/kompendium/gegenstaende`) see the player view of what they may
 * read. A row opens the item dialog (`…/:item`). Search and filters ask the server.
 */
import { toRefSegment } from "@dnd/contracts";
import { useMutation, useQueryClient } from "@tanstack/vue-query";
import { computed, ref } from "vue";
import { useRoute } from "vue-router";

import Badge from "@/components/base/Badge.vue";
import BaseButton from "@/components/base/BaseButton.vue";
import DropdownMenu, { type DropdownItem } from "@/components/base/DropdownMenu.vue";
import SelectInput from "@/components/base/SelectInput.vue";
import StatusBadge from "@/components/base/StatusBadge.vue";
import TextInput from "@/components/base/TextInput.vue";
import ModalDialog from "@/components/content/ModalDialog.vue";
import DataTable, { type TableColumn } from "@/components/data/DataTable.vue";
import EmptyState from "@/components/page/EmptyState.vue";
import InfoNote from "@/components/page/InfoNote.vue";
import PageHeader from "@/components/page/PageHeader.vue";
import ResultBar from "@/components/page/ResultBar.vue";
import { errorMessageKey } from "@/core/api/errors";
import { campaignKey } from "@/core/api/queryClient";
import { campaignHomePath, useCurrentCampaign } from "@/core/campaign/campaign";
import { useCampaignInfiniteQuery } from "@/core/campaign/campaignQuery";
import { useAppI18n } from "@/core/i18n";
import { useCan } from "@/core/permissions/useCan";
import { useSettledTerm } from "@/core/search/settledTerm";
import { useToast } from "@/core/ui/toast";

import { archiveItem, forkItem, type ItemCatalogFilter, type ItemCategory, type ItemListItem, type ItemRarity, restoreItem, setItemReleased } from "../api";
import { useItemFormat } from "../format";
import { ITEM_CATEGORIES, ITEM_CATEGORY_LOOK, ITEM_RARITIES, ITEM_RARITY_TONE } from "../model";
import { itemsQuery } from "../queries";

type Source = "" | "SYSTEM" | "CAMPAIGN" | "archived";

const { t } = useAppI18n();
const toast = useToast();
const route = useRoute();
const queryClient = useQueryClient();
const { can } = useCan();
const format = useItemFormat();
const { campaign, campaignId, segment } = useCurrentCampaign();

const player = computed(() => route.meta.area === "player");
const writable = computed(() => !player.value && !campaign.value?.readOnly);

const term = ref("");
const search = useSettledTerm(term);
const category = ref<ItemCategory | "">("");
const rarity = ref<ItemRarity | "">("");
const source = ref<Source>("");

const filter = computed<ItemCatalogFilter & { archived?: boolean }>(() => ({
  ...(search.value ? { search: search.value } : {}),
  ...(category.value ? { category: category.value } : {}),
  ...(rarity.value ? { rarity: rarity.value } : {}),
  ...(source.value === "SYSTEM" || source.value === "CAMPAIGN" ? { scope: source.value } : {}),
  ...(source.value === "archived" ? { archived: true } : {}),
}));
const items = useCampaignInfiniteQuery(campaignId, (id) => itemsQuery(id, filter.value));
const rows = computed<ItemListItem[]>(() => items.data.value?.pages.flatMap((page) => page.data) ?? []);
const filtered = computed(() => !!(search.value || category.value || rarity.value || source.value));

// i18n-dynamic: items.categories.*, items.rarities.*, items.attunement.*, items.source.*
const categoryOptions = computed(() => [
  { value: "" as const, label: t("items.filter.allCategories") },
  ...ITEM_CATEGORIES.map((value) => ({ value, label: t(`items.categories.${value}`) })),
]);
const rarityOptions = computed(() => [
  { value: "" as const, label: t("items.filter.allRarities") },
  ...ITEM_RARITIES.map((value) => ({ value, label: t(`items.rarities.${value}`) })),
]);
const sourceOptions = computed(() => [
  { value: "" as const, label: t("items.filter.allSources") },
  { value: "SYSTEM" as const, label: t("items.filter.system") },
  { value: "CAMPAIGN" as const, label: t("items.filter.campaign") },
  ...(player.value ? [] : [{ value: "archived" as const, label: t("items.filter.archived") }]),
]);

const columns = computed<TableColumn[]>(() => [
  { key: "name", label: t("items.columns.name"), width: "32%" },
  { key: "category", label: t("items.columns.category") },
  { key: "rarity", label: t("items.columns.rarity") },
  { key: "attunement", label: t("items.columns.attunement") },
  { key: "cost", label: t("items.columns.cost") },
  { key: "source", label: t("items.columns.source") },
  ...(player.value ? [] : [{ key: "players", label: t("items.columns.players") }]),
]);

const params = computed(() => ({ campaign: segment.value ?? "" }));
const viewRoute = (item: ItemListItem) => ({
  name: player.value ? "player-items-item" : "campaign-items-item",
  params: { ...params.value, item: toRefSegment(item.id) },
  query: route.query,
});
const breadcrumb = computed(() => [
  { label: campaign.value?.name ?? "", to: campaign.value ? campaignHomePath(campaign.value) : "/dashboard" },
  { label: t("items.title") },
]);

const failure = ref("");
const refresh = () => queryClient.invalidateQueries({ queryKey: campaignKey(campaignId.value ?? "", "items") });
const busy = ref(false);
async function run(work: () => Promise<unknown>): Promise<void> {
  failure.value = "";
  busy.value = true;
  try {
    await work();
  } catch (error) {
    failure.value = t(errorMessageKey(error));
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
  const id = campaignId.value;
  if (item.view !== "FULL" || !writable.value || !id) return [view];
  if (item.status === "ARCHIVED") {
    return can("items.restore")
      ? [view, { label: t("items.actions.restore"), icon: "ui-refresh", action: () => void restore(item, item.assetVersion, id) }]
      : [view];
  }
  const own = item.scope === "CAMPAIGN";
  return [
    view,
    ...(own && can("items.update")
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
              }),
          },
        ]
      : []),
    ...(own && can("items.delete")
      ? [{ divider: true } as const, { label: t("items.actions.archive"), icon: "orig-truhe" as const, danger: true, action: () => (archiving.value = item) }]
      : []),
  ];
}

// i18n-dynamic: items.players.*
function playersLabel(item: Extract<ItemListItem, { view: "FULL" }>): string {
  if (item.scope === "SYSTEM") return t("items.players.always");
  return t(item.releasedToPlayers ? "items.players.released" : "items.players.hidden");
}
</script>

<template>
  <PageHeader
    :title="t('items.title')"
    icon="nav-gegenstaende"
    :subtitle="player ? t('items.playerSubtitle') : t('items.subtitle')"
    :breadcrumb="breadcrumb"
  />

  <div
    class="mb-4 flex flex-col gap-3 md:flex-row md:items-center"
    role="search"
  >
    <label class="md:min-w-64 md:flex-1">
      <span class="sr-only">{{ t("items.search.label") }}</span>
      <TextInput
        v-model="term"
        type="search"
        icon="aktion-suchen"
        :placeholder="t('items.search.placeholder')"
      />
    </label>
    <label class="md:w-52">
      <span class="sr-only">{{ t("items.filter.category") }}</span>
      <SelectInput
        v-model="category"
        :options="categoryOptions"
      />
    </label>
    <label class="md:w-48">
      <span class="sr-only">{{ t("items.filter.rarity") }}</span>
      <SelectInput
        v-model="rarity"
        :options="rarityOptions"
      />
    </label>
    <label class="md:w-48">
      <span class="sr-only">{{ t("items.filter.source") }}</span>
      <SelectInput
        v-model="source"
        :options="sourceOptions"
        icon="aktion-filter"
      />
    </label>
  </div>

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
      :caption="t('items.caption')"
      :loading="items.isPending.value"
    >
      <template #cell-name="{ row }">
        <div class="min-w-0">
          <RouterLink
            :to="viewRoute(row)"
            class="name-link hover:underline"
          >
            {{ row.name }}
          </RouterLink>
          <p
            v-if="row.summary"
            class="line-clamp-2 text-[0.875rem] leading-snug text-ink-2"
          >
            {{ row.summary }}
          </p>
        </div>
      </template>
      <template #cell-category="{ row }">
        <Badge
          :tone="ITEM_CATEGORY_LOOK[row.category].tone"
          :icon="ITEM_CATEGORY_LOOK[row.category].icon"
        >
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
      </template>
      <template #cell-attunement="{ row }">
        {{ t(`items.attunement.${row.attunementMode}`) }}
      </template>
      <template #cell-cost="{ row }">
        <span class="num whitespace-nowrap">{{ format.cost(row) }}</span>
      </template>
      <template #cell-source="{ row }">
        {{ t(`items.source.${row.scope}`) }}
      </template>
      <template #cell-players="{ row }">
        <div
          v-if="row.view === 'FULL'"
          class="flex flex-wrap items-center gap-1.5"
        >
          <span class="text-[0.875rem]">{{ playersLabel(row) }}</span>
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
          <div class="min-w-0 flex-1">
            <RouterLink
              :to="viewRoute(row)"
              class="name-link text-[1.125rem] leading-tight"
            >
              {{ row.name }}
            </RouterLink>
            <p
              v-if="row.summary"
              class="mt-0.5 line-clamp-2 text-ink-2"
            >
              {{ row.summary }}
            </p>
            <div class="mt-2 flex flex-wrap gap-1.5">
              <Badge
                :tone="ITEM_CATEGORY_LOOK[row.category].tone"
                :icon="ITEM_CATEGORY_LOOK[row.category].icon"
              >
                {{ t(`items.categories.${row.category}`) }}
              </Badge>
              <Badge
                v-if="row.rarity"
                :tone="ITEM_RARITY_TONE[row.rarity]"
              >
                {{ t(`items.rarities.${row.rarity}`) }}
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
        />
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
