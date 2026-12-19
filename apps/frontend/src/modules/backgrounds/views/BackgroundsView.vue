<script setup lang="ts">
/**
 * The backgrounds of the campaign's catalog, all of them its own (the ruleset's official ones are
 * copies too). Game master and editors (`/k/<campaign>/kompendium/hintergruende`) see every one
 * with its release and status, release backgrounds to players, copy any background into a new
 * draft and archive/restore them. Players (`…/spiel/kompendium/hintergruende`) see the
 * player view of what they may read. A row opens the background dialog (`…/:background`). Search
 * and filters ask the server; ordered by code.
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
import { useCampaignInfiniteQuery } from "@/core/campaign/campaignQuery";
import { usePinAction } from "@/core/content/pinAction";
import { useAppI18n } from "@/core/i18n";
import { useFormat } from "@/core/i18n/format";
import { useRuleLabels } from "@/core/rules/ruleLabels";
import { ABILITIES, type Ability } from "@/core/rules/vocabulary";
import { useCan } from "@/core/permissions/useCan";
import { useSettledTerm } from "@/core/search/settledTerm";
import { useToast } from "@/core/ui/toast";
import { focusFieldState } from "@/core/ui/editorFocus";
import MediaImage from "@/modules/media/components/MediaImage.vue";
import { assetCoversQuery } from "@/modules/media/queries";
import CampaignReadOnlyNote from "@/modules/campaigns/components/CampaignReadOnlyNote.vue";

import {
  archiveBackground,
  type BackgroundCatalogFilter,
  type BackgroundListItem,
  forkBackground,
  restoreBackground,
  setBackgroundReleased,
} from "../api";
import { backgroundsQuery } from "../queries";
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
const { list } = useFormat();
const rules = useRuleLabels();
const toast = useToast();
const pinAction = usePinAction("BACKGROUND");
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

const filter = computed<BackgroundCatalogFilter & { archived?: boolean }>(() => {
  const ability = chosen<Ability>("ability");
  return {
    ...(search.value ? { search: search.value } : {}),
    ...(ability.length ? { ability } : {}),
    ...(chosen("status").includes("archived") ? { archived: true } : {}),
    ...languages.query.value,
  };
});
const backgrounds = useCampaignInfiniteQuery(campaignId, (id) => backgroundsQuery(id, filter.value), () => languages.ready.value);
/** Where taken-over content came from (official or a marketplace package), marked beside its name. */
const origins = useContentOrigins(campaignId, () => (backgrounds.data.value?.pages ?? []).flatMap((page) => page.data.map((row) => row.assetId)));
const rows = computed<BackgroundListItem[]>(() => backgrounds.data.value?.pages.flatMap((page) => page.data) ?? []);
const filtered = computed(() => !!search.value || Object.values(active.value).some((values) => values.length > 0) || languages.narrowed.value);
/** The cover pictures, one request per loaded page. */
const coverPages = useQueries({
  queries: computed(() =>
    campaignId.value
      ? (backgrounds.data.value?.pages ?? []).map((page) => assetCoversQuery(campaignId.value!, page.data.map((row) => row.assetId)))
      : [],
  ),
});
const coverOf = (row: BackgroundListItem) => {
  for (const page of coverPages.value) {
    const cover = page.data?.get(row.assetId);
    if (cover) return cover;
  }
  return null;
};
const filters = computed(() => [
  { key: "ability", label: t("backgrounds.filter.ability"), options: ABILITIES.map((value) => ({ value, label: rules.ability(value) })) },
  ...(player.value ? [] : [{ key: "status", label: t("backgrounds.filter.status"), options: [{ value: "archived", label: t("backgrounds.filter.archived") }] }]),
]);

const columns = computed<TableColumn[]>(() => [
  { key: "name", label: t("backgrounds.columns.name"), width: "34%" },
  { key: "abilities", label: t("backgrounds.columns.abilities") },
  { key: "skills", label: t("backgrounds.columns.skills") },
  ...(player.value ? [] : [{ key: "visibility", label: t("backgrounds.columns.visibility") }]),
]);

const params = computed(() => ({ campaign: segment.value ?? "" }));
const viewRoute = (background: BackgroundListItem) => ({
  name: player.value ? "player-backgrounds-background" : "campaign-backgrounds-background",
  params: { ...params.value, background: toRefSegment(background.id) },
  query: route.query,
});
const editRoute = (background: { id: string }) => ({
  name: "campaign-backgrounds-edit",
  params: { ...params.value, background: toRefSegment(background.id) },
  query: route.query,
});
const breadcrumb = computed(() => [
  { label: campaign.value?.name ?? "", to: campaign.value ? campaignHomePath(campaign.value) : "/dashboard" },
  { label: t("backgrounds.title") },
]);

/** The skills every character with the background gets. */
const skillsOf = (background: BackgroundListItem) => list(background.skills.map(rules.skill));

const failure = ref("");
const refresh = () => queryClient.invalidateQueries({ queryKey: campaignKey(campaignId.value ?? "", "backgrounds") });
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

const releaseMutation = useMutation({ mutationFn: (args: Parameters<typeof setBackgroundReleased>) => setBackgroundReleased(...args) });
const forkMutation = useMutation({ mutationFn: (args: Parameters<typeof forkBackground>) => forkBackground(...args) });
const archiveMutation = useMutation({ mutationFn: (args: Parameters<typeof archiveBackground>) => archiveBackground(...args) });
const restoreMutation = useMutation({ mutationFn: (args: Parameters<typeof restoreBackground>) => restoreBackground(...args) });

type FullBackground = Extract<BackgroundListItem, { view: "FULL" }>;

function release(background: FullBackground, released: boolean, id: string): Promise<void> {
  return run(async () => {
    await releaseMutation.mutateAsync([id, background, released]);
    toast.show(t(released ? "backgrounds.toast.released" : "backgrounds.toast.withdrawn", { name: background.name }));
  });
}
function restore(background: { id: string; name: string }, assetVersion: number, id: string): Promise<void> {
  return run(async () => {
    await restoreMutation.mutateAsync([id, background.id, assetVersion]);
    toast.show(t("backgrounds.toast.restored", { name: background.name }));
  });
}

const archiving = ref<FullBackground | null>(null);
const archiveOpen = computed({
  get: () => archiving.value !== null,
  set: (open) => {
    if (!open) archiving.value = null;
  },
});
async function confirmArchive(): Promise<void> {
  const background = archiving.value;
  const id = campaignId.value;
  if (!background || !id) return;
  archiving.value = null;
  await run(async () => {
    const archived = await archiveMutation.mutateAsync([id, background.id, background.assetVersion]);
    toast.show(t("backgrounds.toast.archived", { name: background.name }), {
      action: { label: t("common.actions.undo"), run: () => restore(background, archived.assetVersion, id) },
    });
  });
}

function menu(background: BackgroundListItem): DropdownItem[] {
  const view: DropdownItem = { label: t("backgrounds.actions.view"), icon: "aktion-ansehen", to: viewRoute(background) };
  // Pinning comes right after looking: it keeps the content open beside the work.
  const head: DropdownItem[] = [view, ...pinAction.menuItems(background), ...publishAction.menuItems(background)];
  const id = campaignId.value;
  if (background.view !== "FULL" || !writable.value || !id) return head;
  if (background.status === "ARCHIVED") {
    return can("backgrounds.restore")
      ? [...head, { label: t("backgrounds.actions.restore"), icon: "ui-refresh", action: () => void restore(background, background.assetVersion, id) }]
      : head;
  }
  return [
    ...head,
    ...(can("backgrounds.update")
      ? [{ label: t("backgrounds.actions.edit"), icon: "aktion-bearbeiten" as const, to: editRoute(background) }]
      : []),
    ...(can("backgrounds.update") && !inLibrary()
      ? [
          background.releasedToPlayers
            ? { label: t("backgrounds.actions.withdraw"), icon: "ui-eye-off" as const, action: () => void release(background, false, id) }
            : { label: t("backgrounds.actions.release"), icon: "ui-eye" as const, action: () => void release(background, true, id) },
        ]
      : []),
    ...(can("backgrounds.fork")
      ? [
          {
            label: t("backgrounds.actions.fork"),
            icon: "ui-file" as const,
            action: () =>
              void run(async () => {
                const copy = await forkMutation.mutateAsync([id, background.id]);
                toast.show(t("backgrounds.toast.forked", { name: copy.name }));
                // The copy is a draft to change: its editor opens with the name ready to type over.
                await router.push({ ...editRoute(copy), state: focusFieldState() });
              }),
          },
        ]
      : []),
    ...(can("backgrounds.delete")
      ? [{ divider: true } as const, { label: t("backgrounds.actions.archive"), icon: "orig-truhe" as const, danger: true, action: () => (archiving.value = background) }]
      : []),
  ];
}

/** Who sees the background: every player once released. */
const visibilityOf = (background: FullBackground) => (background.releasedToPlayers ? ("all" as const) : ("gm" as const));

const importMenu = useImportMenu("backgrounds");
</script>

<template>
  <ListPageHeader
    v-bind="importMenu"
    :title="t('backgrounds.title')"
    icon="nav-hintergruende"
    :subtitle="player ? t('backgrounds.playerSubtitle') : t('backgrounds.subtitle')"
    :breadcrumb="breadcrumb"
    :create-label="writable && can('backgrounds.create') ? t('backgrounds.create') : undefined"
    :create-to="{ name: 'campaign-backgrounds-new', params, query: route.query }"
  />

  <CampaignReadOnlyNote
    v-if="!player"
    class="mb-4"
  />
  <ListToolbar
    v-model:query="term"
    v-model:active="active"
    :placeholder="t('backgrounds.search.placeholder')"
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
    v-if="backgrounds.isError.value"
    tone="danger"
  >
    {{ t(errorMessageKey(backgrounds.error.value)) }}
  </InfoNote>
  <template v-else>
    <ResultBar
      v-if="!backgrounds.isPending.value"
      :text="backgrounds.hasNextPage.value ? t('backgrounds.shown', rows.length, { count: rows.length }) : t('backgrounds.count', rows.length, { count: rows.length })"
    />
    <DataTable
      :columns="columns"
      :rows="rows"
      :row-to="viewRoute"
      :caption="t('backgrounds.caption')"
      :loading="backgrounds.isPending.value"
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
              name="nav-hintergruende"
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
      <template #cell-abilities="{ row }">
        <span
          v-if="row.abilities.length"
          class="flex flex-wrap gap-1"
        >
          <Badge
            v-for="ability in row.abilities"
            :key="ability"
            tone="outline"
          >
            {{ rules.ability(ability) }}
          </Badge>
        </span>
        <span
          v-else
          class="text-ink-3"
        >–</span>
      </template>
      <template #cell-skills="{ row }">
        <span v-if="row.skills.length">{{ skillsOf(row) }}</span>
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
          :label="t('backgrounds.actions.menu', { name: row.name })"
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
              name="nav-hintergruende"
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
              <Badge
                v-for="ability in row.abilities"
                :key="ability"
                tone="outline"
              >
                {{ rules.ability(ability) }}
              </Badge>
              <StatusBadge
                v-if="row.view === 'FULL' && row.status !== 'ACTIVE'"
                :status="row.status"
              />
            </div>
            <p
              v-if="row.skills.length"
              class="meta mt-1"
            >
              {{ skillsOf(row) }}
            </p>
          </div>
          <DropdownMenu
            :items="menu(row)"
            :label="t('backgrounds.actions.menu', { name: row.name })"
            class="-mt-2 -mr-2"
          />
        </div>
      </template>
      <template #empty>
        <EmptyState
          v-if="filtered"
          compact
          icon="aktion-suchen"
          :text="t('backgrounds.emptyFilter')"
        />
        <EmptyState
          v-else
          icon="nav-hintergruende"
          :text="player ? t('backgrounds.emptyPlayer') : t('backgrounds.empty')"
        >
          <template
            v-if="writable && can('backgrounds.create')"
            #action
          >
            <BaseButton
              icon="aktion-hinzufuegen"
              :to="{ name: 'campaign-backgrounds-new', params, query: route.query }"
            >
              {{ t("backgrounds.create") }}
            </BaseButton>
          </template>
        </EmptyState>
      </template>
    </DataTable>
    <div
      v-if="backgrounds.hasNextPage.value"
      class="mt-4 flex justify-center"
    >
      <BaseButton
        :loading="backgrounds.isFetchingNextPage.value"
        @click="backgrounds.fetchNextPage()"
      >
        {{ t("backgrounds.loadMore") }}
      </BaseButton>
    </div>
  </template>

  <ModalDialog
    v-model="archiveOpen"
    :title="t('backgrounds.archive.title')"
    :busy="busy"
  >
    <p>{{ t("backgrounds.archive.text", { name: archiving?.name ?? "" }) }}</p>
    <template #footer>
      <BaseButton @click="archiving = null">
        {{ t("common.actions.cancel") }}
      </BaseButton>
      <BaseButton
        variant="danger"
        icon="orig-truhe"
        @click="confirmArchive"
      >
        {{ t("backgrounds.archive.confirm") }}
      </BaseButton>
    </template>
  </ModalDialog>

  <RouterView :key="$route.fullPath" />
</template>
