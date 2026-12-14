<script setup lang="ts">
/**
 * Tab "Zauberlisten" of the spells page: the spell lists of the campaign's catalog (global ones for
 * its ruleset and its own). Game master and editors (`…/kompendium/zauber/listen`) see each with
 * its source, release, status and number of spells, write their own in the drawer
 * (`…/listen/neu`, `…/listen/:list/bearbeiten`), release, archive and restore them. Players
 * (`…/spiel/kompendium/zauber/listen`) see the lists they may read. A row opens the list
 * (`…/listen/:list`) with its spells.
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
import { useAppI18n } from "@/core/i18n";
import { useFormat } from "@/core/i18n/format";
import { useCan } from "@/core/permissions/useCan";
import { useSettledTerm } from "@/core/search/settledTerm";
import { useToast } from "@/core/ui/toast";
import CampaignReadOnlyNote from "@/modules/campaigns/components/CampaignReadOnlyNote.vue";

import { archiveSpellList, restoreSpellList, type SpellListFilter, type SpellListListItem, updateSpellList } from "../api";
import SpellsTabs from "../components/SpellsTabs.vue";
import { spellListsQuery } from "../queries";
import { useImportMenu } from "@/modules/import-export/importEntry";

const { t } = useAppI18n();
const errorText = useErrorText();
const { number } = useFormat();
const toast = useToast();
const route = useRoute();
const queryClient = useQueryClient();
const { can } = useCan();
const { campaign, campaignId, segment } = useCurrentCampaign();

const player = computed(() => route.meta.area === "player");
const writable = computed(() => !player.value && !campaign.value?.readOnly);

const term = ref("");
const search = useSettledTerm(term);
const active = ref<Record<string, string[]>>({});

const filter = computed<SpellListFilter & { archived?: boolean }>(() => {
  const sources = (active.value.source ?? []) as Array<"SYSTEM" | "CAMPAIGN" | "archived">;
  // Archived lists are all the campaign's own, so "Archiviert" shows only them.
  const scopes = sources.filter((value) => value !== "archived");
  return {
    ...(search.value ? { search: search.value } : {}),
    ...(sources.includes("archived") ? { archived: true } : scopes.length === 1 ? { scope: scopes[0] } : {}),
  };
});
const lists = useCampaignInfiniteQuery(campaignId, (id) => spellListsQuery(id, filter.value));
const rows = computed<SpellListListItem[]>(() => lists.data.value?.pages.flatMap((page) => page.data) ?? []);
const filtered = computed(() => !!search.value || Object.values(active.value).some((values) => values.length > 0));

// i18n-dynamic: spells.source.*
const filters = computed(() => [
  {
    key: "source",
    label: t("spells.filter.source"),
    options: [
      { value: "SYSTEM", label: t("spells.source.SYSTEM") },
      { value: "CAMPAIGN", label: t("spells.source.CAMPAIGN") },
      ...(player.value ? [] : [{ value: "archived", label: t("spells.filter.archived") }]),
    ],
  },
]);

const columns = computed<TableColumn[]>(() => [
  { key: "name", label: t("spells.lists.columns.name"), width: "50%" },
  ...(player.value ? [] : [{ key: "entries", label: t("spells.lists.columns.entries"), class: "text-center" }]),
  { key: "source", label: t("spells.columns.source") },
]);

const params = computed(() => ({ campaign: segment.value ?? "" }));
const viewRoute = (list: SpellListListItem) => ({
  name: player.value ? "player-spell-lists-list" : "campaign-spell-lists-list",
  params: { ...params.value, list: toRefSegment(list.id) },
  query: route.query,
});
const editRoute = (list: SpellListListItem) => ({
  name: "campaign-spell-lists-edit",
  params: { ...params.value, list: toRefSegment(list.id) },
  query: route.query,
});
const breadcrumb = computed(() => [
  { label: campaign.value?.name ?? "", to: campaign.value ? campaignHomePath(campaign.value) : "/dashboard" },
  { label: t("spells.title") },
]);

const failure = ref("");
const busy = ref(false);
const refresh = () => queryClient.invalidateQueries({ queryKey: campaignKey(campaignId.value ?? "", "spells") });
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

const releaseMutation = useMutation({ mutationFn: (args: Parameters<typeof updateSpellList>) => updateSpellList(...args) });
const archiveMutation = useMutation({ mutationFn: (args: Parameters<typeof archiveSpellList>) => archiveSpellList(...args) });
const restoreMutation = useMutation({ mutationFn: (args: Parameters<typeof restoreSpellList>) => restoreSpellList(...args) });

type FullList = Extract<SpellListListItem, { view: "FULL" }>;

function release(list: FullList, released: boolean, id: string): Promise<void> {
  return run(async () => {
    await releaseMutation.mutateAsync([
      id,
      list.id,
      { releasedToPlayers: released, expectedVersion: list.version, expectedAssetVersion: list.assetVersion },
    ]);
    toast.show(t(released ? "spells.toast.released" : "spells.toast.withdrawn", { name: list.name }));
  });
}
function restore(list: { id: string; name: string }, assetVersion: number, id: string): Promise<void> {
  return run(async () => {
    await restoreMutation.mutateAsync([id, list.id, assetVersion]);
    toast.show(t("spells.toast.restored", { name: list.name }));
  });
}

const archiving = ref<FullList | null>(null);
const archiveOpen = computed({
  get: () => archiving.value !== null,
  set: (open) => {
    if (!open) archiving.value = null;
  },
});
async function confirmArchive(): Promise<void> {
  const list = archiving.value;
  const id = campaignId.value;
  if (!list || !id) return;
  archiving.value = null;
  await run(async () => {
    const archived = await archiveMutation.mutateAsync([id, list.id, list.assetVersion]);
    toast.show(t("spells.toast.archived", { name: list.name }), {
      action: { label: t("common.actions.undo"), run: () => restore(list, archived.assetVersion, id) },
    });
  });
}

function menu(list: SpellListListItem): DropdownItem[] {
  const view: DropdownItem = { label: t("spells.actions.view"), icon: "aktion-ansehen", to: viewRoute(list) };
  const id = campaignId.value;
  if (list.view !== "FULL" || !writable.value || !id || list.scope !== "CAMPAIGN") return [view];
  if (list.status === "ARCHIVED") {
    return can("spells.restore")
      ? [view, { label: t("spells.actions.restore"), icon: "ui-refresh", action: () => void restore(list, list.assetVersion, id) }]
      : [view];
  }
  return [
    view,
    ...(can("spells.update")
      ? [
          { label: t("spells.actions.edit"), icon: "aktion-bearbeiten" as const, to: editRoute(list) },
          list.releasedToPlayers
            ? { label: t("spells.actions.withdraw"), icon: "ui-eye-off" as const, action: () => void release(list, false, id) }
            : { label: t("spells.actions.release"), icon: "ui-eye" as const, action: () => void release(list, true, id) },
        ]
      : []),
    ...(can("spells.delete")
      ? [{ divider: true } as const, { label: t("spells.actions.archive"), icon: "orig-truhe" as const, danger: true, action: () => (archiving.value = list) }]
      : []),
  ];
}

/** Who sees the list: global ones every player, own ones once released. */
const visibilityOf = (list: FullList) => (list.scope === "SYSTEM" || list.releasedToPlayers ? ("all" as const) : ("gm" as const));

const importMenu = useImportMenu("spell-lists");
</script>

<template>
  <ListPageHeader
    v-bind="importMenu"
    :title="t('spells.title')"
    icon="nav-zauber"
    :subtitle="player ? t('spells.playerSubtitle') : t('spells.subtitle')"
    :breadcrumb="breadcrumb"
    :create-label="writable && can('spells.create') ? t('spells.lists.create') : undefined"
    :create-to="{ name: 'campaign-spell-lists-new', params, query: route.query }"
  />

  <SpellsTabs />

  <CampaignReadOnlyNote
    v-if="!player"
    class="mb-4"
  />
  <ListToolbar
    v-model:query="term"
    v-model:active="active"
    :placeholder="t('spells.lists.searchPlaceholder')"
    :filters="filters"
  />

  <InfoNote
    v-if="failure"
    tone="danger"
    class="mb-4"
    announce
  >
    {{ failure }}
  </InfoNote>

  <InfoNote
    v-if="lists.isError.value"
    tone="danger"
  >
    {{ t(errorMessageKey(lists.error.value)) }}
  </InfoNote>
  <template v-else>
    <ResultBar
      v-if="!lists.isPending.value"
      :text="lists.hasNextPage.value ? t('spells.lists.shown', rows.length, { count: rows.length }) : t('spells.lists.count', rows.length, { count: rows.length })"
    />
    <DataTable
      :columns="columns"
      :rows="rows"
      :row-to="viewRoute"
      :caption="t('spells.lists.caption')"
      :loading="lists.isPending.value"
    >
      <template #cell-name="{ row }">
        <div class="flex min-w-0 items-center gap-3">
          <span class="flex size-12 shrink-0 items-center justify-center rounded-control bg-parchment-sunk text-brand">
            <Icon
              name="orig-buch"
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
            <p
              v-if="row.summary"
              class="line-clamp-2 text-[0.875rem] leading-snug text-ink-2"
            >
              {{ row.summary }}
            </p>
          </div>
        </div>
      </template>
      <template #cell-entries="{ row }">
        <span
          v-if="row.view === 'FULL'"
          class="num"
        >{{ number(row.entryCount) }}</span>
      </template>
      <template #cell-source="{ row }">
        <div class="flex flex-col items-start gap-1">
          <Badge
            :tone="row.scope === 'SYSTEM' ? 'gold' : 'violet'"
            :icon="row.scope === 'SYSTEM' ? 'orig-buch' : 'aktion-bearbeiten'"
            class="whitespace-nowrap"
          >
            {{ t(`spells.source.${row.scope}`) }}
          </Badge>
          <template v-if="row.view === 'FULL'">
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
          </template>
        </div>
      </template>
      <template #actions="{ row }">
        <DropdownMenu
          :items="menu(row)"
          :label="t('spells.actions.menu', { name: row.name })"
        />
      </template>
      <template #mobile="{ row }">
        <div class="flex items-start gap-3">
          <span class="flex size-12 shrink-0 items-center justify-center rounded-control bg-parchment-sunk text-brand">
            <Icon
              name="orig-buch"
              :size="24"
            />
          </span>
          <div class="min-w-0 flex-1">
            <RouterLink
              :to="viewRoute(row)"
              class="name-link text-[1.125rem] leading-tight"
            >
              {{ row.name }}
            </RouterLink>
            <p class="meta">
              {{ t(`spells.source.${row.scope}`) }}<template v-if="row.view === 'FULL'">
                · {{ t("spells.lists.entries", row.entryCount, { count: number(row.entryCount) }) }}
              </template>
            </p>
            <p
              v-if="row.summary"
              class="mt-0.5 line-clamp-2 text-ink-2"
            >
              {{ row.summary }}
            </p>
            <StatusBadge
              v-if="row.view === 'FULL' && row.status !== 'ACTIVE'"
              :status="row.status"
              class="mt-2"
            />
          </div>
          <DropdownMenu
            :items="menu(row)"
            :label="t('spells.actions.menu', { name: row.name })"
            class="-mt-2 -mr-2"
          />
        </div>
      </template>
      <template #empty>
        <EmptyState
          v-if="filtered"
          compact
          icon="aktion-suchen"
          :text="t('spells.lists.emptyFilter')"
        />
        <EmptyState
          v-else
          icon="orig-buch"
          :text="player ? t('spells.lists.emptyPlayer') : t('spells.lists.empty')"
        >
          <template
            v-if="writable && can('spells.create')"
            #action
          >
            <BaseButton
              icon="aktion-hinzufuegen"
              :to="{ name: 'campaign-spell-lists-new', params, query: route.query }"
            >
              {{ t("spells.lists.create") }}
            </BaseButton>
          </template>
        </EmptyState>
      </template>
    </DataTable>
    <div
      v-if="lists.hasNextPage.value"
      class="mt-4 flex justify-center"
    >
      <BaseButton
        :loading="lists.isFetchingNextPage.value"
        @click="lists.fetchNextPage()"
      >
        {{ t("spells.loadMore") }}
      </BaseButton>
    </div>
  </template>

  <ModalDialog
    v-model="archiveOpen"
    :title="t('spells.lists.archive.title')"
    :busy="busy"
  >
    <p>{{ t("spells.lists.archive.text", { name: archiving?.name ?? "" }) }}</p>
    <template #footer>
      <BaseButton @click="archiving = null">
        {{ t("common.actions.cancel") }}
      </BaseButton>
      <BaseButton
        variant="danger"
        icon="orig-truhe"
        @click="confirmArchive"
      >
        {{ t("spells.archive.confirm") }}
      </BaseButton>
    </template>
  </ModalDialog>

  <RouterView :key="$route.fullPath" />
</template>
