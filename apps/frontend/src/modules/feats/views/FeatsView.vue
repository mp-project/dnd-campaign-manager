<script setup lang="ts">
/**
 * The feats of the campaign's catalog, all of them its own (the ruleset's official ones are copies
 * too). Game master and editors (`/k/<campaign>/kompendium/talente`) see every one with its release
 * and status, release feats to players, copy any feat into a new draft and archive/restore them;
 * feats are written in the editor drawer (`…/neu`, `…/:feat/bearbeiten`). Players
 * (`…/spiel/kompendium/talente`) see the player view of what they may read. A
 * row opens the feat dialog (`…/:feat`). Search and filters ask the server; ordered by code.
 */
import { toRefSegment } from "@dnd/contracts";
import { useMutation, useQueries, useQueryClient } from "@tanstack/vue-query";
import { computed, ref } from "vue";
import { useRoute, useRouter } from "vue-router";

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
import { useCampaignInfiniteQuery, useCampaignQuery } from "@/core/campaign/campaignQuery";
import { usePinAction } from "@/core/content/pinAction";
import { useAppI18n } from "@/core/i18n";
import { useFormat } from "@/core/i18n/format";
import { useCan } from "@/core/permissions/useCan";
import { useSettledTerm } from "@/core/search/settledTerm";
import { useToast } from "@/core/ui/toast";
import { focusFieldState } from "@/core/ui/editorFocus";
import MediaImage from "@/modules/media/components/MediaImage.vue";
import { assetCoversQuery } from "@/modules/media/queries";
import CampaignReadOnlyNote from "@/modules/campaigns/components/CampaignReadOnlyNote.vue";

import { archiveFeat, type FeatCatalogFilter, type FeatCategory, type FeatListItem, forkFeat, restoreFeat, setFeatReleased } from "../api";
import { FEAT_CATEGORIES, FEAT_CATEGORY_TONE } from "../model";
import { featCategoriesQuery, featsQuery } from "../queries";
import { useImportMenu } from "@/modules/import-export/importEntry";
import { usePublishAction } from "@/modules/marketplace/publishAction";
import OriginBadge from "@/modules/import-export/components/OriginBadge.vue";
import { useContentOrigins } from "@/modules/import-export/origins";
import ContentLanguageSwitch from "@/modules/campaign-settings/components/ContentLanguageSwitch.vue";
import { useLanguageFilter } from "@/modules/campaign-settings/contentLanguage";
import { useLibraryRulesets } from "@/core/campaign/libraryRulesets";

const { t } = useAppI18n();
// The library keeps no players: nothing of it is released.
const { inLibrary } = useLibraryRulesets();
const errorText = useErrorText();
const { number } = useFormat();
const toast = useToast();
const pinAction = usePinAction("FEAT");
const publishAction = usePublishAction();
const route = useRoute();
const router = useRouter();
const queryClient = useQueryClient();
const { can } = useCan();
const { campaign, campaignId, segment } = useCurrentCampaign();

const player = computed(() => route.meta.area === "player");
const writable = computed(() => !player.value && !campaign.value?.readOnly);

const term = ref("");
const search = useSettledTerm(term);
/** Chosen filter values per filter key (`ListToolbar`). */
const active = ref<Record<string, string[]>>({});
const languages = useLanguageFilter(campaignId);
const chosen = <T extends string>(key: string) => (active.value[key] ?? []) as T[];

const filter = computed<FeatCatalogFilter & { archived?: boolean }>(() => {
  const category = chosen<FeatCategory>("category");
  const repeatable = chosen<"yes" | "no">("repeatable");
  return {
    ...(search.value ? { search: search.value } : {}),
    ...(category.length ? { category } : {}),
    ...(repeatable.length === 1 ? { repeatable: repeatable[0] === "yes" } : {}),
    ...(chosen("status").includes("archived") ? { archived: true } : {}),
    ...languages.query.value,
  };
});
const feats = useCampaignInfiniteQuery(campaignId, (id) => featsQuery(id, filter.value), () => languages.ready.value);
/** Where taken-over content came from (official or a marketplace package), marked beside its name. */
const origins = useContentOrigins(campaignId, () => (feats.data.value?.pages ?? []).flatMap((page) => page.data.map((row) => row.assetId)));
const rows = computed<FeatListItem[]>(() => feats.data.value?.pages.flatMap((page) => page.data) ?? []);
const filtered = computed(() => !!search.value || Object.values(active.value).some((values) => values.length > 0) || languages.narrowed.value);
/** The cover pictures, one request per loaded page. */
const coverPages = useQueries({
  queries: computed(() =>
    campaignId.value
      ? (feats.data.value?.pages ?? []).map((page) => assetCoversQuery(campaignId.value!, page.data.map((row) => row.assetId)))
      : [],
  ),
});
const coverOf = (row: FeatListItem) => {
  for (const page of coverPages.value) {
    const cover = page.data?.get(row.assetId);
    if (cover) return cover;
  }
  return null;
};
/** The ruleset's categories (2014 knows only general feats): the filter offers those. */
const categories = useCampaignQuery(campaignId, (id) => featCategoriesQuery(id));
const categoryOptions = computed(() => categories.data.value?.categories ?? FEAT_CATEGORIES);

// i18n-dynamic: feats.categories.*
const filters = computed(() => [
  ...(categoryOptions.value.length > 1
    ? [{ key: "category", label: t("feats.filter.category"), options: categoryOptions.value.map((value) => ({ value, label: t(`feats.categories.${value}`) })) }]
    : []),
  {
    key: "repeatable",
    label: t("feats.filter.repeatable"),
    options: [
      { value: "yes", label: t("feats.filter.repeatableYes") },
      { value: "no", label: t("feats.filter.repeatableNo") },
    ],
  },
  ...(player.value ? [] : [{ key: "status", label: t("feats.filter.status"), options: [{ value: "archived", label: t("feats.filter.archived") }] }]),
]);

const columns = computed<TableColumn[]>(() => [
  { key: "name", label: t("feats.columns.name"), width: "34%" },
  { key: "category", label: t("feats.columns.category") },
  { key: "prerequisites", label: t("feats.columns.prerequisites") },
  { key: "repeatability", label: t("feats.columns.repeatability") },
  ...(player.value ? [] : [{ key: "visibility", label: t("feats.columns.visibility") }]),
]);

const params = computed(() => ({ campaign: segment.value ?? "" }));
const viewRoute = (feat: FeatListItem) => ({
  name: player.value ? "player-feats-feat" : "campaign-feats-feat",
  params: { ...params.value, feat: toRefSegment(feat.id) },
  query: route.query,
});
const editRoute = (feat: { id: string }) => ({
  name: "campaign-feats-edit",
  params: { ...params.value, feat: toRefSegment(feat.id) },
  query: route.query,
});
const breadcrumb = computed(() => [
  { label: campaign.value?.name ?? "", to: campaign.value ? campaignHomePath(campaign.value) : "/dashboard" },
  { label: t("feats.title") },
]);

/** What a character needs before taking it, in short: the minimum level and whether more applies. */
const prerequisitesOf = (feat: FeatListItem) =>
  [
    ...(feat.minimumCharacterLevel ? [t("feats.fromLevel", { level: number(feat.minimumCharacterLevel) })] : []),
    ...(feat.hasPrerequisites ? [t("feats.columns.hasPrerequisites")] : []),
  ].join(" · ");

const failure = ref("");
const refresh = () => queryClient.invalidateQueries({ queryKey: campaignKey(campaignId.value ?? "", "feats") });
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

const releaseMutation = useMutation({ mutationFn: (args: Parameters<typeof setFeatReleased>) => setFeatReleased(...args) });
const forkMutation = useMutation({ mutationFn: (args: Parameters<typeof forkFeat>) => forkFeat(...args) });
const archiveMutation = useMutation({ mutationFn: (args: Parameters<typeof archiveFeat>) => archiveFeat(...args) });
const restoreMutation = useMutation({ mutationFn: (args: Parameters<typeof restoreFeat>) => restoreFeat(...args) });

type FullFeat = Extract<FeatListItem, { view: "FULL" }>;

function release(feat: FullFeat, released: boolean, id: string): Promise<void> {
  return run(async () => {
    await releaseMutation.mutateAsync([id, feat, released]);
    toast.show(t(released ? "feats.toast.released" : "feats.toast.withdrawn", { name: feat.name }));
  });
}
function restore(feat: { id: string; name: string }, assetVersion: number, id: string): Promise<void> {
  return run(async () => {
    await restoreMutation.mutateAsync([id, feat.id, assetVersion]);
    toast.show(t("feats.toast.restored", { name: feat.name }));
  });
}

const archiving = ref<FullFeat | null>(null);
const archiveOpen = computed({
  get: () => archiving.value !== null,
  set: (open) => {
    if (!open) archiving.value = null;
  },
});
async function confirmArchive(): Promise<void> {
  const feat = archiving.value;
  const id = campaignId.value;
  if (!feat || !id) return;
  archiving.value = null;
  await run(async () => {
    const archived = await archiveMutation.mutateAsync([id, feat.id, feat.assetVersion]);
    toast.show(t("feats.toast.archived", { name: feat.name }), {
      action: { label: t("common.actions.undo"), run: () => restore(feat, archived.assetVersion, id) },
    });
  });
}

function menu(feat: FeatListItem): DropdownItem[] {
  const view: DropdownItem = { label: t("feats.actions.view"), icon: "aktion-ansehen", to: viewRoute(feat) };
  // Pinning comes right after looking: it keeps the content open beside the work.
  const head: DropdownItem[] = [view, ...pinAction.menuItems(feat), ...publishAction.menuItems(feat)];
  const id = campaignId.value;
  if (feat.view !== "FULL" || !writable.value || !id) return head;
  if (feat.status === "ARCHIVED") {
    return can("feats.restore")
      ? [...head, { label: t("feats.actions.restore"), icon: "ui-refresh", action: () => void restore(feat, feat.assetVersion, id) }]
      : head;
  }
  return [
    ...head,
    ...(can("feats.update") ? [{ label: t("feats.actions.edit"), icon: "aktion-bearbeiten" as const, to: editRoute(feat) }] : []),
    ...(can("feats.update") && !inLibrary()
      ? [
          feat.releasedToPlayers
            ? { label: t("feats.actions.withdraw"), icon: "ui-eye-off" as const, action: () => void release(feat, false, id) }
            : { label: t("feats.actions.release"), icon: "ui-eye" as const, action: () => void release(feat, true, id) },
        ]
      : []),
    ...(can("feats.fork")
      ? [
          {
            label: t("feats.actions.fork"),
            icon: "ui-file" as const,
            action: () =>
              void run(async () => {
                const copy = await forkMutation.mutateAsync([id, feat.id]);
                toast.show(t("feats.toast.forked", { name: copy.name }));
                // The copy is a draft to change: its editor opens with the name ready to type over.
                await router.push({ ...editRoute(copy), state: focusFieldState() });
              }),
          },
        ]
      : []),
    ...(can("feats.delete")
      ? [{ divider: true } as const, { label: t("feats.actions.archive"), icon: "orig-truhe" as const, danger: true, action: () => (archiving.value = feat) }]
      : []),
  ];
}

/** Who sees the feat: every player once released. */
const visibilityOf = (feat: FullFeat) => (feat.releasedToPlayers ? ("all" as const) : ("gm" as const));

const importMenu = useImportMenu("feats");
</script>

<template>
  <ListPageHeader
    v-bind="importMenu"
    :title="t('feats.title')"
    icon="nav-talente"
    :subtitle="player ? t('feats.playerSubtitle') : t('feats.subtitle')"
    :breadcrumb="breadcrumb"
    :create-label="writable && can('feats.create') ? t('feats.create') : undefined"
    :create-to="{ name: 'campaign-feats-new', params, query: route.query }"
  />

  <CampaignReadOnlyNote
    v-if="!player"
    class="mb-4"
  />
  <ListToolbar
    v-model:query="term"
    v-model:active="active"
    :placeholder="t('feats.search.placeholder')"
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
    v-if="feats.isError.value"
    tone="danger"
  >
    {{ t(errorMessageKey(feats.error.value)) }}
  </InfoNote>
  <template v-else>
    <ResultBar
      v-if="!feats.isPending.value"
      :text="feats.hasNextPage.value ? t('feats.shown', rows.length, { count: rows.length }) : t('feats.count', rows.length, { count: rows.length })"
    />
    <DataTable
      :columns="columns"
      :rows="rows"
      :row-to="viewRoute"
      :caption="t('feats.caption')"
      :loading="feats.isPending.value"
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
              name="nav-talente"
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
        <Badge
          :tone="FEAT_CATEGORY_TONE[row.category]"
          class="whitespace-nowrap"
        >
          {{ t(`feats.categories.${row.category}`) }}
        </Badge>
      </template>
      <template #cell-prerequisites="{ row }">
        <span v-if="prerequisitesOf(row)">{{ prerequisitesOf(row) }}</span>
        <span
          v-else
          class="text-ink-3"
        >–</span>
      </template>
      <template #cell-repeatability="{ row }">
        <Badge
          v-if="row.repeatabilityMode && row.repeatabilityMode !== 'ONCE'"
          tone="sand"
          icon="ui-refresh"
          class="whitespace-nowrap"
        >
          {{ t("feats.repeatable") }}
        </Badge>
        <span
          v-else
          class="text-ink-3"
        >–</span>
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
          :label="t('feats.actions.menu', { name: row.name })"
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
              name="nav-talente"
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
            <div class="mt-2 flex flex-wrap items-center gap-1.5">
              <Badge :tone="FEAT_CATEGORY_TONE[row.category]">
                {{ t(`feats.categories.${row.category}`) }}
              </Badge>
              <Badge
                v-if="row.repeatabilityMode && row.repeatabilityMode !== 'ONCE'"
                tone="sand"
              >
                {{ t("feats.repeatable") }}
              </Badge>
              <StatusBadge
                v-if="row.view === 'FULL' && row.status !== 'ACTIVE'"
                :status="row.status"
              />
            </div>
            <p
              v-if="prerequisitesOf(row)"
              class="meta mt-1"
            >
              {{ prerequisitesOf(row) }}
            </p>
          </div>
          <DropdownMenu
            :items="menu(row)"
            :label="t('feats.actions.menu', { name: row.name })"
            class="-mt-2 -mr-2"
          />
        </div>
      </template>
      <template #empty>
        <EmptyState
          v-if="filtered"
          compact
          icon="aktion-suchen"
          :text="t('feats.emptyFilter')"
        />
        <EmptyState
          v-else
          icon="nav-talente"
          :text="player ? t('feats.emptyPlayer') : t('feats.empty')"
        >
          <template
            v-if="writable && can('feats.create')"
            #action
          >
            <BaseButton
              icon="aktion-hinzufuegen"
              :to="{ name: 'campaign-feats-new', params, query: route.query }"
            >
              {{ t("feats.create") }}
            </BaseButton>
          </template>
        </EmptyState>
      </template>
    </DataTable>
    <div
      v-if="feats.hasNextPage.value"
      class="mt-4 flex justify-center"
    >
      <BaseButton
        :loading="feats.isFetchingNextPage.value"
        @click="feats.fetchNextPage()"
      >
        {{ t("feats.loadMore") }}
      </BaseButton>
    </div>
  </template>

  <ModalDialog
    v-model="archiveOpen"
    :title="t('feats.archive.title')"
    :busy="busy"
  >
    <p>{{ t("feats.archive.text", { name: archiving?.name ?? "" }) }}</p>
    <template #footer>
      <BaseButton @click="archiving = null">
        {{ t("common.actions.cancel") }}
      </BaseButton>
      <BaseButton
        variant="danger"
        icon="orig-truhe"
        @click="confirmArchive"
      >
        {{ t("feats.archive.confirm") }}
      </BaseButton>
    </template>
  </ModalDialog>

  <RouterView :key="$route.fullPath" />
</template>
