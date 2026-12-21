<script setup lang="ts">
/**
 * The encounters of the campaign. Game master and editors (`/k/<campaign>/abenteuer/encounter`) see
 * every encounter with its difficulty for the group, opponents, reward and who sees it (its share),
 * move it to another state (a victory or defeat books the reputation of its reward), duplicate and
 * archive/restore it; players (`…/spiel/encounter`) see the encounters shared with them in the
 * player view. Search and filters narrow the list; a row opens the dialog (`…/:encounter`).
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
import { useCampaignQuery } from "@/core/campaign/campaignQuery";
import { usePinAction } from "@/core/content/pinAction";
import { useAppI18n } from "@/core/i18n";
import { useEntryRoute } from "@/core/ui/contentWindow";
import { useCan } from "@/core/permissions/useCan";
import { foldText } from "@/core/search/settledTerm";
import { focusFieldState } from "@/core/ui/editorFocus";
import { useToast } from "@/core/ui/toast";
import type { Visibility } from "@/core/ui/visibility";
import ContentLanguageSwitch from "@/modules/campaign-settings/components/ContentLanguageSwitch.vue";
import CampaignReadOnlyNote from "@/modules/campaigns/components/CampaignReadOnlyNote.vue";
import { contentSharesQuery } from "@/modules/content-shares/queries";
import { assetCoversQuery } from "@/modules/media/queries";

import { archiveEncounter, duplicateEncounter, type EncounterListItem, restoreEncounter } from "../api";
import EncounterImage from "../components/EncounterImage.vue";
import { useEncounterFormat } from "../format";
import {
  compareEncounters,
  difficultyOf,
  ENCOUNTER_RATING_TONE,
  ENCOUNTER_RATINGS,
  ENCOUNTER_STATES,
  ENCOUNTER_TYPE_LOOK,
  ENCOUNTER_TYPES,
  encounterMatches,
  opponentCount,
  refOf,
  stateLookOf,
  stateTargetsOf,
} from "../model";
import { encountersQuery } from "../queries";
import { useEncounterStateChange } from "../stateChange";
import { useImportMenu } from "@/modules/import-export/importEntry";
import { usePublishAction } from "@/modules/marketplace/publishAction";
import OriginBadge from "@/modules/import-export/components/OriginBadge.vue";
import { useContentOrigins } from "@/modules/import-export/origins";

const { t } = useAppI18n();
const errorText = useErrorText();
const toast = useToast();
const pinAction = usePinAction("ENCOUNTER");
const publishAction = usePublishAction();
const route = useRoute();
const router = useRouter();
const queryClient = useQueryClient();
const { can } = useCan();
const { campaign, campaignId, segment } = useCurrentCampaign();
const encounterFormat = useEncounterFormat();
const stateChange = useEncounterStateChange(() => campaignId.value);

const player = computed(() => route.meta.area === "player");
const writable = computed(() => !player.value && !campaign.value?.readOnly);

const term = ref("");
/** Chosen filter values per filter key (`ListToolbar`). */
const active = ref<Record<string, string[]>>({});
const chosen = (key: string) => active.value[key] ?? [];
const archived = computed(() => chosen("status").includes("archived"));
const sort = ref("name");

const encounters = useCampaignQuery(campaignId, (id) => encountersQuery(id, archived.value));
/** Where taken-over content came from (official or a marketplace package), marked beside its name. */
const origins = useContentOrigins(campaignId, () => (encounters.data.value ?? []).map((row) => row.assetId));

/** The pictures, one request per hundred encounters (the route's limit). */
const COVER_BATCH = 100;
const coverPages = useQueries({
  queries: computed(() => {
    const id = campaignId.value;
    const ids = (encounters.data.value ?? []).map((encounter) => encounter.assetId);
    if (!id) return [];
    return Array.from({ length: Math.ceil(ids.length / COVER_BATCH) }, (_, page) =>
      assetCoversQuery(id, ids.slice(page * COVER_BATCH, (page + 1) * COVER_BATCH)),
    );
  }),
});
const coverOf = (encounter: EncounterListItem) => {
  for (const page of coverPages.value) {
    const cover = page.data?.get(encounter.assetId);
    if (cover) return cover;
  }
  return null;
};
/** Who sees an encounter is its share; only game master and editors ask. */
const shares = useCampaignQuery(campaignId, (id) => contentSharesQuery(id), () => !player.value);

/** Who sees an encounter (its share); null until the shares are known, so nothing claims "game master only" too early. */
const visibilityOf = (encounter: EncounterListItem): Visibility | null => {
  const known = shares.data.value;
  if (!known) return null;
  const share = known.get(encounter.assetId);
  return !share ? "gm" : share.audience === "ALL_PLAYERS" ? "all" : "selected";
};
const locationOf = (encounter: EncounterListItem) => refOf(encounter.references, encounter.locationAssetId);
/** The method of the campaign's edition, from any encounter of the full view (all share the ruleset). */
const method = computed(() => {
  const full = (encounters.data.value ?? []).find((encounter) => encounter.view === "FULL");
  return full?.view === "FULL" ? full.difficulty.method : "DMG_2014";
});

/** Search or a filter narrows the list ("Archiviert" chooses another list, it narrows nothing). */
const filtered = computed(() => !!term.value.trim() || Object.entries(active.value).some(([key, values]) => key !== "status" && values.length > 0));
const rows = computed(() => {
  const criteria = {
    needle: foldText(term.value.trim()),
    types: chosen("type"),
    states: chosen("state"),
    difficulties: chosen("difficulty"),
    locations: chosen("location"),
    visibility: chosen("visibility"),
    visibilityOf,
  };
  return (encounters.data.value ?? []).filter((encounter) => encounterMatches(encounter, criteria)).sort(compareEncounters(sort.value));
});
const total = computed(() => encounters.data.value?.length ?? 0);

// i18n-dynamic: encounters.types.*, encounters.states.*, common.visibility.*
const filters = computed(() => {
  const locations = new Map(
    (encounters.data.value ?? []).flatMap((encounter) => {
      const location = locationOf(encounter);
      return location ? [[location.assetId, location.name] as const] : [];
    }),
  );
  return [
    { key: "type", label: t("encounters.filter.type"), options: ENCOUNTER_TYPES.map((value) => ({ value, label: t(`encounters.types.${value}`) })) },
    { key: "state", label: t("encounters.filter.state"), options: ENCOUNTER_STATES.map((value) => ({ value, label: t(`encounters.states.${value}`) })) },
    ...(player.value
      ? []
      : [
          {
            key: "difficulty",
            label: t("encounters.filter.difficulty"),
            options: ENCOUNTER_RATINGS.filter((rating) => rating !== "TRIVIAL" || method.value === "DMG_2014").map((value) => ({
              value,
              label: encounterFormat.difficulty(method.value, value),
            })),
          },
        ]),
    ...(locations.size
      ? [
          {
            key: "location",
            label: t("encounters.filter.location"),
            options: [...locations].map(([value, label]) => ({ value, label })).sort((left, right) => left.label.localeCompare(right.label)),
          },
        ]
      : []),
    ...(player.value
      ? []
      : [
          // Offered once the shares are known; without them nobody can tell who sees an encounter.
          ...(shares.data.value
            ? [
                {
                  key: "visibility",
                  label: t("encounters.filter.visibility"),
                  options: (["all", "selected", "gm"] as const).map((value) => ({ value, label: t(`common.visibility.${value}.label`) })),
                },
              ]
            : []),
          { key: "status", label: t("encounters.filter.status"), options: [{ value: "archived", label: t("encounters.filter.archived") }] },
        ]),
  ];
});
const sortOptions = computed(() => [
  { value: "name", label: t("encounters.sort.name") },
  ...(player.value ? [] : [{ value: "difficulty", label: t("encounters.sort.difficulty") }]),
  { value: "state", label: t("encounters.sort.state") },
  { value: "updated", label: t("encounters.sort.updated") },
]);

const columns = computed<TableColumn[]>(() => [
  { key: "name", label: t("encounters.columns.name"), width: "34%" },
  { key: "state", label: t("encounters.columns.state") },
  ...(player.value ? [] : [{ key: "difficulty", label: t("encounters.columns.difficulty") }]),
  // The place gets its own column only on wide screens (else the table would scroll); below the name otherwise.
  { key: "location", label: t("encounters.columns.location"), class: "hidden 2xl:table-cell" },
  ...(player.value
    ? []
    : [
        { key: "opponents", label: t("encounters.columns.opponents") },
        { key: "reward", label: t("encounters.columns.reward"), class: "hidden xl:table-cell" },
        { key: "visibility", label: t("encounters.columns.visibility") },
      ]),
]);

const params = computed(() => ({ campaign: segment.value ?? "" }));
const viewRoute = (encounter: { id: string }) => ({
  name: player.value ? "player-encounters-encounter" : "campaign-encounters-encounter",
  params: { ...params.value, encounter: toRefSegment(encounter.id) },
  query: route.query,
});
const editRoute = (encounter: { id: string }) => ({
  name: "campaign-encounters-edit",
  params: { ...params.value, encounter: toRefSegment(encounter.id) },
  query: route.query,
});
const entryRoute = useEntryRoute(viewRoute, editRoute);
const breadcrumb = computed(() => [
  { label: campaign.value?.name ?? "", to: campaign.value ? campaignHomePath(campaign.value) : "/dashboard" },
  { label: t("encounters.title") },
]);

const failure = ref("");
const busy = ref(false);
const refresh = () => queryClient.invalidateQueries({ queryKey: campaignKey(campaignId.value ?? "", "encounters") });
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

const archiveMutation = useMutation({ mutationFn: (args: Parameters<typeof archiveEncounter>) => archiveEncounter(...args) });
const restoreMutation = useMutation({ mutationFn: (args: Parameters<typeof restoreEncounter>) => restoreEncounter(...args) });
const duplicateMutation = useMutation({ mutationFn: (args: Parameters<typeof duplicateEncounter>) => duplicateEncounter(...args) });

function restore(encounter: { id: string; name: string }, assetVersion: number, id: string): Promise<void> {
  return run(async () => {
    await restoreMutation.mutateAsync([id, encounter.id, assetVersion]);
    toast.show(t("encounters.toast.restored", { name: encounter.name }));
  });
}

/** Copies an encounter as a planned one with its pictures; the copy's editor opens with its name selected. */
function duplicate(encounter: { id: string }, id: string): Promise<void> {
  return run(async () => {
    const copy = await duplicateMutation.mutateAsync([id, encounter.id]);
    toast.show(t("encounters.toast.duplicated", { name: copy.name }));
    await router.push({ ...editRoute(copy), state: focusFieldState() });
  });
}

type FullRow = Extract<EncounterListItem, { view: "FULL" }>;
const archiving = ref<FullRow | null>(null);
const archiveOpen = computed({
  get: () => archiving.value !== null,
  set: (open) => {
    if (!open && !busy.value) archiving.value = null;
  },
});
/** Archives the encounter in the open dialog, which stays open (busy) until the answer. */
async function confirmArchive(): Promise<void> {
  const encounter = archiving.value;
  const id = campaignId.value;
  if (!encounter || !id) return;
  // Archiving ends the encounter's share, and restoring doesn't bring it back: the toast says so.
  const visibility = visibilityOf(encounter);
  const shared = visibility === "all" || visibility === "selected";
  await run(async () => {
    const done = await archiveMutation.mutateAsync([id, encounter.id, encounter.assetVersion]);
    toast.show(t(shared ? "encounters.toast.archivedShareEnded" : "encounters.toast.archived", { name: encounter.name }), {
      action: { label: t("common.actions.undo"), run: () => restore(encounter, done.assetVersion, id) },
    });
  });
  archiving.value = null;
}

function stateItems(encounter: FullRow): DropdownItem[] {
  if (!can("encounters.changeState")) return [];
  return [
    { heading: t("encounters.actions.changeState") },
    ...stateTargetsOf(encounter).map((target) => ({
      label: encounterFormat.target(target),
      icon: stateLookOf(target).icon,
      action: () => void stateChange.change(encounter, target),
    })),
  ];
}

function menu(encounter: EncounterListItem): DropdownItem[] {
  const head: DropdownItem[] = [
    { label: t("encounters.actions.view"), icon: "aktion-ansehen", to: viewRoute(encounter) },
    ...pinAction.menuItems(encounter), ...publishAction.menuItems(encounter),
  ];
  const id = campaignId.value;
  if (encounter.view !== "FULL" || !writable.value || !id) return head;
  if (encounter.status === "ARCHIVED") {
    return can("encounters.restore")
      ? [...head, { label: t("encounters.actions.restore"), icon: "ui-refresh", action: () => void restore(encounter, encounter.assetVersion, id) }]
      : head;
  }
  const states = stateItems(encounter);
  const edit: DropdownItem[] = can("encounters.update") ? [{ label: t("encounters.actions.edit"), icon: "aktion-bearbeiten", to: editRoute(encounter) }] : [];
  const copy: DropdownItem[] = can("encounters.create")
    ? [{ label: t("encounters.actions.duplicate"), icon: "orig-buecher", action: () => void duplicate(encounter, id) }]
    : [];
  return [
    ...head,
    ...edit,
    ...copy,
    ...(states.length ? [{ divider: true } as const, ...states] : []),
    ...(can("encounters.delete")
      ? [{ divider: true } as const, { label: t("encounters.actions.archive"), icon: "orig-truhe" as const, danger: true, action: () => (archiving.value = encounter) }]
      : []),
  ];
}

const importMenu = useImportMenu("encounters");
</script>

<template>
  <ListPageHeader
    v-bind="importMenu"
    :title="t('encounters.title')"
    icon="nav-encounter"
    :subtitle="player ? t('encounters.playerSubtitle') : t('encounters.subtitle')"
    :breadcrumb="breadcrumb"
    :create-label="writable && can('encounters.create') ? t('encounters.create') : undefined"
    :create-to="{ name: 'campaign-encounters-new', params, query: route.query }"
  />

  <CampaignReadOnlyNote
    v-if="!player"
    class="mb-4"
  />
  <ListToolbar
    v-model:query="term"
    v-model:active="active"
    v-model:sort="sort"
    :placeholder="t('encounters.search.placeholder')"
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
    v-if="encounters.isError.value"
    tone="danger"
  >
    {{ t(errorMessageKey(encounters.error.value)) }}
  </InfoNote>
  <template v-else>
    <ResultBar
      v-if="!encounters.isPending.value && total > 0"
      v-model:sort="sort"
      :views="false"
      :sort-options="sortOptions"
      :text="filtered ? t('encounters.shown', { count: rows.length, total }) : t('encounters.count', total, { count: total })"
    />

    <DataTable
      :columns="columns"
      :rows="rows"
      :row-to="entryRoute"
      :caption="t('encounters.caption')"
      :loading="encounters.isPending.value"
    >
      <template #cell-name="{ row }">
        <div class="flex min-w-0 items-start gap-3">
          <EncounterImage
            v-if="campaignId"
            :campaign-id="campaignId"
            :cover="coverOf(row)"
            :type="row.type"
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
              <Badge
                :tone="ENCOUNTER_TYPE_LOOK[row.type].tone"
                :icon="ENCOUNTER_TYPE_LOOK[row.type].icon"
              >
                {{ t(`encounters.types.${row.type}`) }}
              </Badge>
              <span
                v-if="locationOf(row)"
                class="meta inline-flex items-center gap-1 2xl:hidden"
              >
                <Icon
                  name="ui-pin"
                  :size="16"
                />
                {{ locationOf(row)!.name }}
              </span>
            </p>
          </div>
        </div>
      </template>
      <template #cell-state="{ row }">
        <Badge
          :tone="stateLookOf(row).tone"
          :icon="stateLookOf(row).icon"
        >
          {{ encounterFormat.state(row) }}
        </Badge>
      </template>
      <template #cell-difficulty="{ row }">
        <span
          v-if="row.view === 'FULL' && difficultyOf(row)"
          class="inline-flex items-center gap-1"
        >
          <Badge :tone="ENCOUNTER_RATING_TONE[difficultyOf(row)!]">
            {{ encounterFormat.difficulty(row.difficulty.method, difficultyOf(row)!) }}
          </Badge>
          <Icon
            v-if="row.difficultyOverride"
            name="aktion-bearbeiten"
            :size="16"
            class="text-ink-3"
            :label="t('encounters.columns.overridden')"
          />
        </span>
        <span
          v-else
          class="text-ink-3"
        >–</span>
      </template>
      <template #cell-location="{ row }">
        <span
          v-if="locationOf(row)"
          class="inline-flex items-center gap-1.5"
        >
          <Icon
            name="ui-pin"
            :size="16"
            class="shrink-0 text-earth"
          />
          {{ locationOf(row)!.name }}
        </span>
        <span
          v-else
          class="text-ink-3"
        >–</span>
      </template>
      <template #cell-opponents="{ row }">
        <span
          v-if="opponentCount(row)"
          class="num inline-flex items-center gap-1.5 whitespace-nowrap"
        >
          <Icon
            name="ui-swords"
            :size="16"
            class="text-earth"
          />
          {{ t("encounters.opponents", opponentCount(row), { count: opponentCount(row) }) }}
        </span>
        <span
          v-else
          class="text-ink-3"
        >–</span>
      </template>
      <template #cell-reward="{ row }">
        <span
          v-if="row.view === 'FULL' && encounterFormat.rewardSummary(row)"
          class="num"
        >{{ encounterFormat.rewardSummary(row) }}</span>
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
          <EncounterImage
            v-if="campaignId"
            :campaign-id="campaignId"
            :cover="coverOf(row)"
            :type="row.type"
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
              <Badge
                :tone="ENCOUNTER_TYPE_LOOK[row.type].tone"
                :icon="ENCOUNTER_TYPE_LOOK[row.type].icon"
              >
                {{ t(`encounters.types.${row.type}`) }}
              </Badge>
              <Badge
                :tone="stateLookOf(row).tone"
                :icon="stateLookOf(row).icon"
              >
                {{ encounterFormat.state(row) }}
              </Badge>
              <Badge
                v-if="row.view === 'FULL' && difficultyOf(row)"
                :tone="ENCOUNTER_RATING_TONE[difficultyOf(row)!]"
              >
                {{ encounterFormat.difficulty(row.difficulty.method, difficultyOf(row)!) }}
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
              <template v-if="locationOf(row)">
                <dt class="text-ink-2">
                  {{ t("encounters.columns.location") }}
                </dt>
                <dd>{{ locationOf(row)!.name }}</dd>
              </template>
              <template v-if="opponentCount(row)">
                <dt class="text-ink-2">
                  {{ t("encounters.columns.opponents") }}
                </dt>
                <dd class="num">
                  {{ t("encounters.opponents", opponentCount(row), { count: opponentCount(row) }) }}
                </dd>
              </template>
              <template v-if="row.view === 'FULL' && encounterFormat.rewardSummary(row)">
                <dt class="text-ink-2">
                  {{ t("encounters.columns.reward") }}
                </dt>
                <dd class="num">
                  {{ encounterFormat.rewardSummary(row) }}
                </dd>
              </template>
            </dl>
          </div>
        </div>
      </template>
      <template #actions="{ row }">
        <DropdownMenu
          :items="menu(row)"
          :label="t('encounters.actions.menu', { name: row.name })"
        />
      </template>
      <template #empty>
        <EmptyState
          v-if="filtered"
          compact
          icon="aktion-suchen"
          :text="t('encounters.emptyFilter')"
        />
        <EmptyState
          v-else
          icon="nav-encounter"
          :text="archived ? t('encounters.emptyArchived') : player ? t('encounters.emptyPlayer') : t('encounters.empty')"
        >
          <template
            v-if="writable && !archived && can('encounters.create')"
            #action
          >
            <BaseButton
              icon="aktion-hinzufuegen"
              :to="{ name: 'campaign-encounters-new', params, query: route.query }"
            >
              {{ t("encounters.create") }}
            </BaseButton>
          </template>
        </EmptyState>
      </template>
    </DataTable>
  </template>

  <ModalDialog
    v-model="archiveOpen"
    :title="t('encounters.archive.title')"
    :busy="busy"
  >
    <p>{{ t("encounters.archive.text", { name: archiving?.name ?? "" }) }}</p>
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
        {{ t("encounters.archive.confirm") }}
      </BaseButton>
    </template>
  </ModalDialog>

  <RouterView :key="$route.fullPath" />
</template>
