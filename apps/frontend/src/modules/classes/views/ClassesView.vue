<script setup lang="ts">
/**
 * The classes of the campaign's catalog, all of them its own (the ruleset's official ones are
 * copies too). Game master and editors (`/k/<campaign>/kompendium/klassen`) see every one with its
 * release and status, release classes to players, copy any class with its subclasses into a new
 * draft and archive/restore them. Players (`…/spiel/kompendium/klassen`) see the player view
 * of what they may read. A row opens the class dialog (`…/:class`). Search and filters ask the
 * server; ordered by code.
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
import { useCan } from "@/core/permissions/useCan";
import { useSettledTerm } from "@/core/search/settledTerm";
import { focusFieldState } from "@/core/ui/editorFocus";
import { useToast } from "@/core/ui/toast";
import MediaImage from "@/modules/media/components/MediaImage.vue";
import { assetCoversQuery } from "@/modules/media/queries";
import CampaignReadOnlyNote from "@/modules/campaigns/components/CampaignReadOnlyNote.vue";

import { ABILITIES } from "@/core/rules/vocabulary";
import { useRuleLabels } from "@/core/rules/ruleLabels";
import { usePublishAction } from "@/modules/marketplace/publishAction";
import OriginBadge from "@/modules/import-export/components/OriginBadge.vue";
import { useContentOrigins } from "@/modules/import-export/origins";
import ContentLanguageSwitch from "@/modules/campaign-settings/components/ContentLanguageSwitch.vue";
import { useLanguageFilter } from "@/modules/campaign-settings/contentLanguage";
import { useLibraryRulesets } from "@/core/campaign/libraryRulesets";

import { archiveClass, type CastingType, type ClassCatalogFilter, type ClassListItem, forkClass, type HitDie, restoreClass, setClassReleased } from "../api";
import { useClassFormat } from "../format";
import { CASTING_TONE, CASTING_TYPES, HIT_DICE } from "../model";
import { classesQuery } from "../queries";

const { t } = useAppI18n();
// The library keeps no players: nothing of it is released.
const { inLibrary } = useLibraryRulesets();
const errorText = useErrorText();
const format = useClassFormat();
const rules = useRuleLabels();
const toast = useToast();
const pinAction = usePinAction("CLASS");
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

const filter = computed<ClassCatalogFilter & { archived?: boolean }>(() => {
  const hitDie = chosen<HitDie>("hitDie");
  const primaryAbility = chosen<(typeof ABILITIES)[number]>("primaryAbility");
  const spellcastingType = chosen<CastingType>("casting");
  return {
    ...(search.value ? { search: search.value } : {}),
    ...(hitDie.length ? { hitDie } : {}),
    ...(primaryAbility.length ? { primaryAbility } : {}),
    ...(spellcastingType.length ? { spellcastingType } : {}),
    ...(chosen("status").includes("archived") ? { archived: true } : {}),
    ...languages.query.value,
  };
});
const classes = useCampaignInfiniteQuery(campaignId, (id) => classesQuery(id, filter.value), () => languages.ready.value);
/** Where taken-over content came from (official or a marketplace package), marked beside its name. */
const origins = useContentOrigins(campaignId, () => (classes.data.value?.pages ?? []).flatMap((page) => page.data.map((row) => row.assetId)));
const rows = computed<ClassListItem[]>(() => classes.data.value?.pages.flatMap((page) => page.data) ?? []);
const filtered = computed(() => !!search.value || Object.values(active.value).some((values) => values.length > 0) || languages.narrowed.value);
/** The cover pictures, one request per loaded page. */
const coverPages = useQueries({
  queries: computed(() =>
    campaignId.value
      ? (classes.data.value?.pages ?? []).map((page) => assetCoversQuery(campaignId.value!, page.data.map((row) => row.assetId)))
      : [],
  ),
});
const coverOf = (row: ClassListItem) => {
  for (const page of coverPages.value) {
    const cover = page.data?.get(row.assetId);
    if (cover) return cover;
  }
  return null;
};
const filters = computed(() => [
  { key: "hitDie", label: t("classes.filter.hitDie"), options: HIT_DICE.map((value) => ({ value, label: format.hitDie(value) })) },
  { key: "primaryAbility", label: t("classes.filter.primaryAbility"), options: ABILITIES.map((value) => ({ value, label: rules.ability(value) })) },
  { key: "casting", label: t("classes.filter.casting"), options: CASTING_TYPES.map((value) => ({ value, label: format.casting(value) })) },
  ...(player.value ? [] : [{ key: "status", label: t("classes.filter.status"), options: [{ value: "archived", label: t("classes.filter.archived") }] }]),
]);

const columns = computed<TableColumn[]>(() => [
  { key: "name", label: t("classes.columns.name"), width: "32%" },
  { key: "hitDie", label: t("classes.columns.hitDie") },
  { key: "primary", label: t("classes.columns.primary") },
  { key: "saves", label: t("classes.columns.saves"), class: "hidden 2xl:table-cell" },
  { key: "casting", label: t("classes.columns.casting") },
  ...(player.value ? [] : [{ key: "visibility", label: t("classes.columns.visibility") }]),
]);

const params = computed(() => ({ campaign: segment.value ?? "" }));
const viewRoute = (item: ClassListItem | { id: string }) => ({
  name: player.value ? "player-classes-class" : "campaign-classes-class",
  params: { ...params.value, class: toRefSegment(item.id) },
  query: route.query,
});
const editRoute = (item: { id: string }) => ({
  name: "campaign-classes-edit",
  params: { ...params.value, class: toRefSegment(item.id) },
  query: route.query,
});
const breadcrumb = computed(() => [
  { label: campaign.value?.name ?? "", to: campaign.value ? campaignHomePath(campaign.value) : "/dashboard" },
  { label: t("classes.title") },
]);

const failure = ref("");
const refresh = () => queryClient.invalidateQueries({ queryKey: campaignKey(campaignId.value ?? "", "classes") });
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

const releaseMutation = useMutation({ mutationFn: (args: Parameters<typeof setClassReleased>) => setClassReleased(...args) });
const forkMutation = useMutation({ mutationFn: (args: Parameters<typeof forkClass>) => forkClass(...args) });
const archiveMutation = useMutation({ mutationFn: (args: Parameters<typeof archiveClass>) => archiveClass(...args) });
const restoreMutation = useMutation({ mutationFn: (args: Parameters<typeof restoreClass>) => restoreClass(...args) });

type FullClass = Extract<ClassListItem, { view: "FULL" }>;

function release(item: FullClass, released: boolean, id: string): Promise<void> {
  return run(async () => {
    await releaseMutation.mutateAsync([id, item, released]);
    toast.show(t(released ? "classes.toast.released" : "classes.toast.withdrawn", { name: item.name }));
  });
}
function restore(item: { id: string; name: string }, assetVersion: number, id: string): Promise<void> {
  return run(async () => {
    await restoreMutation.mutateAsync([id, item.id, assetVersion]);
    toast.show(t("classes.toast.restored", { name: item.name }));
  });
}

const archiving = ref<FullClass | null>(null);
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
    toast.show(t("classes.toast.archived", { name: item.name }), {
      action: { label: t("common.actions.undo"), run: () => restore(item, archived.assetVersion, id) },
    });
  });
}

function menu(item: ClassListItem): DropdownItem[] {
  const view: DropdownItem = { label: t("classes.actions.view"), icon: "aktion-ansehen", to: viewRoute(item) };
  // Pinning comes right after looking: it keeps the content open beside the work.
  const head: DropdownItem[] = [view, ...pinAction.menuItems(item), ...publishAction.menuItems(item)];
  const id = campaignId.value;
  if (item.view !== "FULL" || !writable.value || !id) return head;
  if (item.status === "ARCHIVED") {
    return can("classes.restore")
      ? [...head, { label: t("classes.actions.restore"), icon: "ui-refresh", action: () => void restore(item, item.assetVersion, id) }]
      : head;
  }
  return [
    ...head,
    ...(can("classes.update") ? [{ label: t("classes.actions.edit"), icon: "aktion-bearbeiten" as const, to: editRoute(item) }] : []),
    ...(can("classes.update") && !inLibrary()
      ? [
          item.releasedToPlayers
            ? { label: t("classes.actions.withdraw"), icon: "ui-eye-off" as const, action: () => void release(item, false, id) }
            : { label: t("classes.actions.release"), icon: "ui-eye" as const, action: () => void release(item, true, id) },
        ]
      : []),
    ...(can("classes.fork")
      ? [
          {
            label: t("classes.actions.fork"),
            icon: "ui-file" as const,
            action: () =>
              void run(async () => {
                const copy = await forkMutation.mutateAsync([id, item.id]);
                toast.show(t("classes.toast.forked", { name: copy.name }));
                // The copy is a draft to change: its editor opens with the name ready to type over.
                await router.push({ ...editRoute(copy), state: focusFieldState() });
              }),
          },
        ]
      : []),
    ...(can("classes.delete")
      ? [{ divider: true } as const, { label: t("classes.actions.archive"), icon: "orig-truhe" as const, danger: true, action: () => (archiving.value = item) }]
      : []),
  ];
}

/** Who sees the class: every player once released. */
const visibilityOf = (item: FullClass) => (item.releasedToPlayers ? ("all" as const) : ("gm" as const));
</script>

<template>
  <ListPageHeader
    :title="t('classes.title')"
    icon="nav-klassen"
    :subtitle="player ? t('classes.playerSubtitle') : t('classes.subtitle')"
    :breadcrumb="breadcrumb"
    :create-label="writable && can('classes.create') ? t('classes.create') : undefined"
    :create-to="{ name: 'campaign-classes-new', params, query: route.query }"
  />

  <CampaignReadOnlyNote
    v-if="!player"
    class="mb-4"
  />
  <ListToolbar
    v-model:query="term"
    v-model:active="active"
    :placeholder="t('classes.search.placeholder')"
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
    v-if="classes.isError.value"
    tone="danger"
  >
    {{ t(errorMessageKey(classes.error.value)) }}
  </InfoNote>
  <template v-else>
    <ResultBar
      v-if="!classes.isPending.value"
      :text="classes.hasNextPage.value ? t('classes.shown', rows.length, { count: rows.length }) : t('classes.count', rows.length, { count: rows.length })"
    />
    <DataTable
      :columns="columns"
      :rows="rows"
      :row-to="viewRoute"
      :caption="t('classes.caption')"
      :loading="classes.isPending.value"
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
              name="nav-klassen"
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
      <template #cell-hitDie="{ row }">
        <span class="font-heading font-bold text-heading">{{ format.hitDie(row.hitDie) }}</span>
      </template>
      <template #cell-primary="{ row }">
        {{ format.primaryAbilities(row.primaryAbilities) }}
      </template>
      <template #cell-saves="{ row }">
        <span v-if="row.savingThrows.length">{{ format.savingThrows(row.savingThrows) }}</span>
        <span
          v-else
          class="text-ink-3"
        >–</span>
      </template>
      <template #cell-casting="{ row }">
        <Badge
          v-if="row.spellcastingType !== 'NONE'"
          :tone="CASTING_TONE[row.spellcastingType]"
          icon="ui-sparkle"
          class="whitespace-nowrap"
        >
          {{ format.casting(row.spellcastingType, true) }}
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
          :label="t('classes.actions.menu', { name: row.name })"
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
              name="nav-klassen"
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
              <Badge tone="sand">
                {{ format.hitDie(row.hitDie) }}
              </Badge>
              <Badge
                v-if="row.spellcastingType !== 'NONE'"
                :tone="CASTING_TONE[row.spellcastingType]"
              >
                {{ format.casting(row.spellcastingType, true) }}
              </Badge>
              <StatusBadge
                v-if="row.view === 'FULL' && row.status !== 'ACTIVE'"
                :status="row.status"
              />
            </div>
            <p class="meta mt-1">
              {{ format.primaryAbilities(row.primaryAbilities) }}
            </p>
          </div>
          <DropdownMenu
            :items="menu(row)"
            :label="t('classes.actions.menu', { name: row.name })"
            class="-mt-2 -mr-2"
          />
        </div>
      </template>
      <template #empty>
        <EmptyState
          v-if="filtered"
          compact
          icon="aktion-suchen"
          :text="t('classes.emptyFilter')"
        />
        <EmptyState
          v-else
          icon="nav-klassen"
          :text="player ? t('classes.emptyPlayer') : t('classes.empty')"
        >
          <template
            v-if="writable && can('classes.create')"
            #action
          >
            <BaseButton
              icon="aktion-hinzufuegen"
              :to="{ name: 'campaign-classes-new', params, query: route.query }"
            >
              {{ t("classes.create") }}
            </BaseButton>
          </template>
        </EmptyState>
      </template>
    </DataTable>
    <div
      v-if="classes.hasNextPage.value"
      class="mt-4 flex justify-center"
    >
      <BaseButton
        :loading="classes.isFetchingNextPage.value"
        @click="classes.fetchNextPage()"
      >
        {{ t("classes.loadMore") }}
      </BaseButton>
    </div>
  </template>

  <ModalDialog
    v-model="archiveOpen"
    :title="t('classes.archive.title')"
    :busy="busy"
  >
    <p>{{ t("classes.archive.text", { name: archiving?.name ?? "" }) }}</p>
    <template #footer>
      <BaseButton @click="archiving = null">
        {{ t("common.actions.cancel") }}
      </BaseButton>
      <BaseButton
        variant="danger"
        icon="orig-truhe"
        @click="confirmArchive"
      >
        {{ t("classes.archive.confirm") }}
      </BaseButton>
    </template>
  </ModalDialog>

  <RouterView :key="$route.fullPath" />
</template>
