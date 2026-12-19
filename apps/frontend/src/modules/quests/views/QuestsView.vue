<script setup lang="ts">
/**
 * The quests of the campaign. Game master and editors (`/k/<campaign>/abenteuer/quests`) see every
 * quest with who sees it (its share), move it to another state and archive/restore it; players
 * (`…/spiel/quests`) see the quests shared with them in the player view. Each row names kind,
 * state (with the run of a repeatable quest), giver, the goals reached and the reward. Search and
 * filters narrow the list; a row opens the dialog (`…/:quest`).
 */
import { toRefSegment } from "@dnd/contracts";
import { useMutation, useQueries, useQueryClient } from "@tanstack/vue-query";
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
import { useCampaignQuery } from "@/core/campaign/campaignQuery";
import { usePinAction } from "@/core/content/pinAction";
import { pruneDerivedFilters } from "@/core/ui/listFilters";
import { useAppI18n } from "@/core/i18n";
import { useEntryRoute } from "@/core/ui/contentWindow";
import { useCan } from "@/core/permissions/useCan";
import { foldText } from "@/core/search/settledTerm";
import { useToast } from "@/core/ui/toast";
import type { Visibility } from "@/core/ui/visibility";
import ContentLanguageSwitch from "@/modules/campaign-settings/components/ContentLanguageSwitch.vue";
import CampaignReadOnlyNote from "@/modules/campaigns/components/CampaignReadOnlyNote.vue";
import { contentSharesQuery } from "@/modules/content-shares/queries";
import { assetCoversQuery } from "@/modules/media/queries";

import { archiveQuest, type QuestListItem, restoreQuest } from "../api";
import QuestImage from "../components/QuestImage.vue";
import { useQuestFormat } from "../format";
import { canRunAgain, compareQuests, QUEST_STATE_LOOK, QUEST_STATES, QUEST_TYPE_TONE, QUEST_TYPES, questMatches, refOf } from "../model";
import { questsQuery } from "../queries";
import { useQuestStateChange } from "../stateChange";
import { useImportMenu } from "@/modules/import-export/importEntry";
import { usePublishAction } from "@/modules/marketplace/publishAction";
import OriginBadge from "@/modules/import-export/components/OriginBadge.vue";
import { useContentOrigins } from "@/modules/import-export/origins";

const { t } = useAppI18n();
const errorText = useErrorText();
const toast = useToast();
const pinAction = usePinAction("QUEST");
const publishAction = usePublishAction();
const route = useRoute();
const queryClient = useQueryClient();
const { can } = useCan();
const { campaign, campaignId, segment } = useCurrentCampaign();
const questFormat = useQuestFormat();
const stateChange = useQuestStateChange(() => campaignId.value);

const player = computed(() => route.meta.area === "player");
const writable = computed(() => !player.value && !campaign.value?.readOnly);

const term = ref("");
/** Chosen filter values per filter key (`ListToolbar`). */
const active = ref<Record<string, string[]>>({});
const chosen = (key: string) => active.value[key] ?? [];
const archived = computed(() => chosen("status").includes("archived"));
const sort = ref("name");

const quests = useCampaignQuery(campaignId, (id) => questsQuery(id, archived.value));
/** Where taken-over content came from (official or a marketplace package), marked beside its name. */
const origins = useContentOrigins(campaignId, () => (quests.data.value ?? []).map((row) => row.assetId));

/** The pictures, one request per hundred quests (the route's limit). */
const COVER_BATCH = 100;
const coverPages = useQueries({
  queries: computed(() => {
    const id = campaignId.value;
    const ids = (quests.data.value ?? []).map((quest) => quest.assetId);
    if (!id) return [];
    return Array.from({ length: Math.ceil(ids.length / COVER_BATCH) }, (_, page) =>
      assetCoversQuery(id, ids.slice(page * COVER_BATCH, (page + 1) * COVER_BATCH)),
    );
  }),
});
const coverOf = (quest: QuestListItem) => {
  for (const page of coverPages.value) {
    const cover = page.data?.get(quest.assetId);
    if (cover) return cover;
  }
  return null;
};
/** Who sees a quest is its share; only game master and editors ask. */
const shares = useCampaignQuery(campaignId, (id) => contentSharesQuery(id), () => !player.value);

/** Who sees a quest (its share); null until the shares are known, so nothing claims "game master only" too early. */
const visibilityOf = (quest: QuestListItem): Visibility | null => {
  const known = shares.data.value;
  if (!known) return null;
  const share = known.get(quest.assetId);
  return !share ? "gm" : share.audience === "ALL_PLAYERS" ? "all" : "selected";
};
const giverOf = (quest: QuestListItem) => refOf(quest.references, quest.giverAssetId);

/** Search or a filter narrows the list ("Archiviert" chooses another list, it narrows nothing). */
const filtered = computed(() => !!term.value.trim() || Object.entries(active.value).some(([key, values]) => key !== "status" && values.length > 0));
const rows = computed(() => {
  const criteria = {
    needle: foldText(term.value.trim()),
    types: chosen("type"),
    states: chosen("state"),
    givers: chosen("giver"),
    repeat: chosen("repeat"),
    visibility: chosen("visibility"),
    visibilityOf,
  };
  return (quests.data.value ?? []).filter((quest) => questMatches(quest, criteria)).sort(compareQuests(sort.value));
});
const total = computed(() => quests.data.value?.length ?? 0);

// i18n-dynamic: quests.types.*, quests.states.*, common.visibility.*
const filters = computed(() => {
  const givers = new Map((quests.data.value ?? []).flatMap((quest) => {
    const giver = giverOf(quest);
    return giver ? [[giver.assetId, giver.name] as const] : [];
  }));
  return [
    { key: "type", label: t("quests.filter.type"), options: QUEST_TYPES.map((value) => ({ value, label: t(`quests.types.${value}`) })) },
    { key: "state", label: t("quests.filter.state"), options: QUEST_STATES.map((value) => ({ value, label: t(`quests.states.${value}`) })) },
    ...(givers.size
      ? [
          {
            key: "giver",
            label: t("quests.filter.giver"),
            options: [...givers].map(([value, label]) => ({ value, label })).sort((left, right) => left.label.localeCompare(right.label)),
          },
        ]
      : []),
    {
      key: "repeat",
      label: t("quests.filter.repeat"),
      options: [
        { value: "repeatable", label: t("quests.filter.repeatable") },
        { value: "once", label: t("quests.filter.once") },
      ],
    },
    ...(player.value
      ? []
      : [
          // Offered once the shares are known; without them nobody can tell who sees a quest.
          ...(shares.data.value
            ? [
                {
                  key: "visibility",
                  label: t("quests.filter.visibility"),
                  options: (["all", "selected", "gm"] as const).map((value) => ({ value, label: t(`common.visibility.${value}.label`) })),
                },
              ]
            : []),
          { key: "status", label: t("quests.filter.status"), options: [{ value: "archived", label: t("quests.filter.archived") }] },
        ]),
  ];
});
pruneDerivedFilters(active, () => filters.value, ["giver"]);
const sortOptions = computed(() => [
  { value: "name", label: t("quests.sort.name") },
  { value: "type", label: t("quests.sort.type") },
  { value: "state", label: t("quests.sort.state") },
  { value: "updated", label: t("quests.sort.updated") },
]);

const columns = computed<TableColumn[]>(() => [
  { key: "name", label: t("quests.columns.name"), width: "34%" },
  { key: "state", label: t("quests.columns.state") },
  // The giver gets its own column only on wide screens (else the table would scroll); below the name otherwise.
  { key: "giver", label: t("quests.columns.giver"), class: "hidden 2xl:table-cell" },
  { key: "progress", label: t("quests.columns.progress") },
  { key: "reward", label: t("quests.columns.reward"), class: "hidden xl:table-cell" },
  ...(player.value ? [] : [{ key: "visibility", label: t("quests.columns.visibility") }]),
]);

const params = computed(() => ({ campaign: segment.value ?? "" }));
const viewRoute = (quest: { id: string }) => ({
  name: player.value ? "player-quests-quest" : "campaign-quests-quest",
  params: { ...params.value, quest: toRefSegment(quest.id) },
  query: route.query,
});
const editRoute = (quest: { id: string }) => ({
  name: "campaign-quests-edit",
  params: { ...params.value, quest: toRefSegment(quest.id) },
  query: route.query,
});
const entryRoute = useEntryRoute(viewRoute, editRoute);
const breadcrumb = computed(() => [
  { label: campaign.value?.name ?? "", to: campaign.value ? campaignHomePath(campaign.value) : "/dashboard" },
  { label: t("quests.title") },
]);

const failure = ref("");
const busy = ref(false);
const refresh = () => queryClient.invalidateQueries({ queryKey: campaignKey(campaignId.value ?? "", "quests") });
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

const archiveMutation = useMutation({ mutationFn: (args: Parameters<typeof archiveQuest>) => archiveQuest(...args) });
const restoreMutation = useMutation({ mutationFn: (args: Parameters<typeof restoreQuest>) => restoreQuest(...args) });

function restore(quest: { id: string; name: string }, assetVersion: number, id: string): Promise<void> {
  return run(async () => {
    await restoreMutation.mutateAsync([id, quest.id, assetVersion]);
    toast.show(t("quests.toast.restored", { name: quest.name }));
  });
}

type FullRow = Extract<QuestListItem, { view: "FULL" }>;
const archiving = ref<FullRow | null>(null);
const archiveOpen = computed({
  get: () => archiving.value !== null,
  set: (open) => {
    if (!open && !busy.value) archiving.value = null;
  },
});
/** Archives the quest in the open dialog, which stays open (busy) until the answer. */
async function confirmArchive(): Promise<void> {
  const quest = archiving.value;
  const id = campaignId.value;
  if (!quest || !id) return;
  // Archiving ends the quest's share, and restoring doesn't bring it back: the toast says so.
  const visibility = visibilityOf(quest);
  const shared = visibility === "all" || visibility === "selected";
  await run(async () => {
    const done = await archiveMutation.mutateAsync([id, quest.id, quest.assetVersion]);
    toast.show(t(shared ? "quests.toast.archivedShareEnded" : "quests.toast.archived", { name: quest.name }), {
      action: { label: t("common.actions.undo"), run: () => restore(quest, done.assetVersion, id) },
    });
  });
  archiving.value = null;
}

// i18n-dynamic: quests.states.*
function stateItems(quest: FullRow): DropdownItem[] {
  if (!can("quests.changeState")) return [];
  return [
    { heading: t("quests.actions.changeState") },
    ...QUEST_STATES.filter((state) => state !== quest.state).map((state) => ({
      label: t(`quests.states.${state}`),
      icon: QUEST_STATE_LOOK[state].icon,
      action: () => void stateChange.change(quest, state),
    })),
    ...(canRunAgain(quest) ? [{ label: t("quests.actions.rerun"), icon: "ui-refresh" as const, action: () => void stateChange.rerun(quest) }] : []),
  ];
}

function menu(quest: QuestListItem): DropdownItem[] {
  const head: DropdownItem[] = [
    { label: t("quests.actions.view"), icon: "aktion-ansehen", to: viewRoute(quest) },
    ...pinAction.menuItems(quest), ...publishAction.menuItems(quest),
  ];
  const id = campaignId.value;
  if (quest.view !== "FULL" || !writable.value || !id) return head;
  if (quest.status === "ARCHIVED") {
    return can("quests.restore")
      ? [...head, { label: t("quests.actions.restore"), icon: "ui-refresh", action: () => void restore(quest, quest.assetVersion, id) }]
      : head;
  }
  const states = stateItems(quest);
  const edit: DropdownItem[] = can("quests.update") ? [{ label: t("quests.actions.edit"), icon: "aktion-bearbeiten", to: editRoute(quest) }] : [];
  return [
    ...head,
    ...edit,
    ...(states.length ? [{ divider: true } as const, ...states] : []),
    ...(can("quests.delete")
      ? [{ divider: true } as const, { label: t("quests.actions.archive"), icon: "orig-truhe" as const, danger: true, action: () => (archiving.value = quest) }]
      : []),
  ];
}

const importMenu = useImportMenu("quests");
</script>

<template>
  <ListPageHeader
    v-bind="importMenu"
    :title="t('quests.title')"
    icon="nav-quests"
    :subtitle="player ? t('quests.playerSubtitle') : t('quests.subtitle')"
    :breadcrumb="breadcrumb"
    :create-label="writable && can('quests.create') ? t('quests.create') : undefined"
    :create-to="{ name: 'campaign-quests-new', params, query: route.query }"
  />

  <CampaignReadOnlyNote
    v-if="!player"
    class="mb-4"
  />
  <ListToolbar
    v-model:query="term"
    v-model:active="active"
    v-model:sort="sort"
    :placeholder="t('quests.search.placeholder')"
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
    v-if="quests.isError.value"
    tone="danger"
  >
    {{ t(errorMessageKey(quests.error.value)) }}
  </InfoNote>
  <template v-else>
    <ResultBar
      v-if="!quests.isPending.value && total > 0"
      v-model:sort="sort"
      :views="false"
      :sort-options="sortOptions"
      :text="filtered ? t('quests.shown', { count: rows.length, total }) : t('quests.count', total, { count: total })"
    />

    <DataTable
      :columns="columns"
      :rows="rows"
      :row-to="entryRoute"
      :caption="t('quests.caption')"
      :loading="quests.isPending.value"
    >
      <template #cell-name="{ row }">
        <div class="flex min-w-0 items-start gap-3">
          <QuestImage
            v-if="campaignId"
            :campaign-id="campaignId"
            :cover="coverOf(row)"
            :size="32"
            class="mt-0.5"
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
              v-if="row.summary"
              class="line-clamp-2 text-[0.875rem] leading-snug text-ink-2"
            >
              {{ row.summary }}
            </p>
            <p class="mt-1 flex flex-wrap items-center gap-1.5">
              <Badge :tone="QUEST_TYPE_TONE[row.type]">
                {{ t(`quests.types.${row.type}`) }}
              </Badge>
              <span
                v-if="giverOf(row)"
                class="meta inline-flex items-center gap-1 2xl:hidden"
              >
                <Icon
                  :name="giverOf(row)!.assetType === 'FACTION' ? 'nav-fraktionen' : 'ui-user'"
                  :size="16"
                />
                {{ giverOf(row)!.name }}
              </span>
            </p>
          </div>
        </div>
      </template>
      <template #cell-state="{ row }">
        <div class="flex flex-col items-start gap-1">
          <Badge
            :tone="QUEST_STATE_LOOK[row.state].tone"
            :icon="QUEST_STATE_LOOK[row.state].icon"
          >
            {{ t(`quests.states.${row.state}`) }}
          </Badge>
          <span
            v-if="row.repeatable"
            class="meta num inline-flex items-center gap-1 whitespace-nowrap"
          >
            <Icon
              name="ui-refresh"
              :size="16"
            />
            {{ questFormat.run(row) }}
          </span>
        </div>
      </template>
      <template #cell-giver="{ row }">
        <span
          v-if="giverOf(row)"
          class="inline-flex items-center gap-1.5"
        >
          <Icon
            :name="giverOf(row)!.assetType === 'FACTION' ? 'nav-fraktionen' : 'ui-user'"
            :size="16"
            class="shrink-0 text-earth"
          />
          {{ giverOf(row)!.name }}
        </span>
        <span
          v-else
          class="text-ink-3"
        >–</span>
      </template>
      <template #cell-progress="{ row }">
        <span
          v-if="row.progress.total"
          class="num whitespace-nowrap"
        >{{ t("quests.progress", { done: row.progress.done, total: row.progress.total }) }}</span>
        <span
          v-else
          class="text-ink-3"
        >–</span>
      </template>
      <template #cell-reward="{ row }">
        <span
          v-if="questFormat.rewardSummary(row.rewards)"
          class="num"
        >{{ questFormat.rewardSummary(row.rewards) }}</span>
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
          <QuestImage
            v-if="campaignId"
            :campaign-id="campaignId"
            :cover="coverOf(row)"
            class="mt-0.5"
          />
          <div class="min-w-0 flex-1">
            <p class="name-link text-[1.125rem] leading-tight">
              {{ row.name }}
            </p>
            <p
              v-if="row.summary"
              class="mt-0.5 line-clamp-2 text-[0.9375rem] leading-snug text-ink-2"
            >
              {{ row.summary }}
            </p>
            <div class="mt-1.5 flex flex-wrap items-center gap-2">
              <Badge :tone="QUEST_TYPE_TONE[row.type]">
                {{ t(`quests.types.${row.type}`) }}
              </Badge>
              <Badge
                :tone="QUEST_STATE_LOOK[row.state].tone"
                :icon="QUEST_STATE_LOOK[row.state].icon"
              >
                {{ t(`quests.states.${row.state}`) }}
              </Badge>
              <StatusBadge
                v-if="row.view === 'FULL' && row.status !== 'ACTIVE'"
                :status="row.status"
              />
              <VisibilityLabel
                v-if="row.view === 'FULL' && visibilityOf(row)"
                :value="visibilityOf(row)!"
                short
                :size="16"
                class="meta"
              />
            </div>
            <dl class="mt-2 grid grid-cols-[auto_1fr] gap-x-3 gap-y-0.5 text-[0.9375rem]">
              <template v-if="giverOf(row)">
                <dt class="text-ink-2">
                  {{ t("quests.columns.giver") }}
                </dt>
                <dd>{{ giverOf(row)!.name }}</dd>
              </template>
              <template v-if="row.progress.total">
                <dt class="text-ink-2">
                  {{ t("quests.columns.progress") }}
                </dt>
                <dd class="num">
                  {{ t("quests.progress", { done: row.progress.done, total: row.progress.total }) }}
                </dd>
              </template>
              <template v-if="questFormat.rewardSummary(row.rewards)">
                <dt class="text-ink-2">
                  {{ t("quests.columns.reward") }}
                </dt>
                <dd class="num">
                  {{ questFormat.rewardSummary(row.rewards) }}
                </dd>
              </template>
              <template v-if="row.repeatable">
                <dt class="text-ink-2">
                  {{ t("quests.filter.repeatable") }}
                </dt>
                <dd class="num">
                  {{ questFormat.run(row) }}
                </dd>
              </template>
            </dl>
          </div>
        </div>
      </template>
      <template #actions="{ row }">
        <DropdownMenu
          :items="menu(row)"
          :label="t('quests.actions.menu', { name: row.name })"
        />
      </template>
      <template #empty>
        <EmptyState
          v-if="filtered"
          compact
          icon="aktion-suchen"
          :text="t('quests.emptyFilter')"
        />
        <EmptyState
          v-else
          icon="nav-quests"
          :text="archived ? t('quests.emptyArchived') : player ? t('quests.emptyPlayer') : t('quests.empty')"
        >
          <template
            v-if="writable && !archived && can('quests.create')"
            #action
          >
            <BaseButton
              icon="aktion-hinzufuegen"
              :to="{ name: 'campaign-quests-new', params, query: route.query }"
            >
              {{ t("quests.create") }}
            </BaseButton>
          </template>
        </EmptyState>
      </template>
    </DataTable>
  </template>

  <ModalDialog
    v-model="archiveOpen"
    :title="t('quests.archive.title')"
    :busy="busy"
  >
    <p>{{ t("quests.archive.text", { name: archiving?.name ?? "" }) }}</p>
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
        {{ t("quests.archive.confirm") }}
      </BaseButton>
    </template>
  </ModalDialog>

  <RouterView :key="$route.fullPath" />
</template>
