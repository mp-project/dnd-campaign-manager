<script setup lang="ts">
/**
 * The factions of the campaign. Game master and editors (`/k/<campaign>/welt/fraktionen`) see every
 * faction with its state and who sees it (its share), and archive/restore; players
 * (`…/spiel/fraktionen`) see the factions shared with them in the player view. Each row names kind,
 * seat, leadership with the known members and the relationships to other factions. Search and
 * filters narrow the list; a row opens the dialog (`…/:faction`).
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
import ReputationTierBadge from "@/modules/reputation/components/ReputationTierBadge.vue";
import { REPUTATION_TIERS } from "@/modules/reputation/model";
import { useReputationPoints } from "@/modules/reputation/points";
import { useReputationAccounts } from "@/modules/reputation/subject";
import { useCampaignFeatures } from "@/core/campaign/campaignFeatures";

import { archiveFaction, type FactionListItem, restoreFaction } from "../api";
import FactionEmblem from "../components/FactionEmblem.vue";
import {
  compareFactions,
  factionMatches,
  FACTION_RELATIONSHIP_TONE,
  FACTION_STATE_TONE,
  FACTION_STATES,
  FACTION_TYPE_TONE,
  FACTION_TYPES,
  orderRelationships,
} from "../model";
import { factionsQuery } from "../queries";
import { useImportMenu } from "@/modules/import-export/importEntry";
import { usePublishAction } from "@/modules/marketplace/publishAction";
import OriginBadge from "@/modules/import-export/components/OriginBadge.vue";
import { useContentOrigins } from "@/modules/import-export/origins";

const { t } = useAppI18n();
const errorText = useErrorText();
const toast = useToast();
const pinAction = usePinAction("FACTION");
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
const sort = ref("name");

const factions = useCampaignQuery(campaignId, (id) => factionsQuery(id, archived.value));
/** Where taken-over content came from (official or a marketplace package), marked beside its name. */
const origins = useContentOrigins(campaignId, () => (factions.data.value ?? []).map((row) => row.assetId));

/** The group's reputation with each faction: a column, filter and sort for game master and editors while the campaign keeps it. */
const features = useCampaignFeatures();
const reputationShown = computed(() => !player.value && features.isOn("reputation") && can("reputation.read"));
const reputation = useReputationAccounts(() => reputationShown.value);
const reputationOf = (faction: FactionListItem) => (reputationShown.value ? (reputation.bySubject.value.get(faction.assetId) ?? null) : null);
const pointsText = useReputationPoints();
/** Who sees a faction is its share; only game master and editors ask. */
const shares = useCampaignQuery(campaignId, (id) => contentSharesQuery(id), () => !player.value);

/** The emblems, one request per hundred factions (the route's limit). */
const COVER_BATCH = 100;
const coverPages = useQueries({
  queries: computed(() => {
    const id = campaignId.value;
    const ids = (factions.data.value ?? []).map((faction) => faction.assetId);
    if (!id) return [];
    return Array.from({ length: Math.ceil(ids.length / COVER_BATCH) }, (_, page) =>
      assetCoversQuery(id, ids.slice(page * COVER_BATCH, (page + 1) * COVER_BATCH)),
    );
  }),
});
const coverOf = (faction: FactionListItem) => {
  for (const page of coverPages.value) {
    const cover = page.data?.get(faction.assetId);
    if (cover) return cover;
  }
  return null;
};

/** Who sees a faction (its share); null until the shares are known, so nothing claims "game master only" too early. */
const visibilityOf = (faction: FactionListItem): Visibility | null => {
  const known = shares.data.value;
  if (!known) return null;
  const share = known.get(faction.assetId);
  return !share ? "gm" : share.audience === "ALL_PLAYERS" ? "all" : "selected";
};

/** Relationships for the row, close ones first; at most three, the rest counted. */
const RELATIONS_SHOWN = 3;
const relationsOf = (faction: FactionListItem) => orderRelationships(faction.relationships).slice(0, RELATIONS_SHOWN);
const moreRelationsOf = (faction: FactionListItem) => Math.max(0, faction.relationships.length - RELATIONS_SHOWN);

/** Search or a filter narrows the list ("Archiviert" chooses another list, it narrows nothing). */
const filtered = computed(() => !!term.value.trim() || Object.entries(active.value).some(([key, values]) => key !== "status" && values.length > 0));
const rows = computed(() => {
  const criteria = {
    needle: foldText(term.value.trim()),
    types: chosen("type"),
    states: chosen("state"),
    seats: chosen("seat"),
    visibility: chosen("visibility"),
    visibilityOf,
  };
  const tiers = reputationShown.value ? chosen("reputation") : [];
  const byReputation = (left: FactionListItem, right: FactionListItem) =>
    (reputationOf(right)?.points ?? -Infinity) - (reputationOf(left)?.points ?? -Infinity) || left.name.localeCompare(right.name);
  return (factions.data.value ?? [])
    .filter((faction) => factionMatches(faction, criteria))
    .filter((faction) => !tiers.length || tiers.includes(reputationOf(faction)?.tier ?? "none"))
    .sort(sort.value === "reputation" && reputationShown.value ? byReputation : compareFactions(sort.value));
});
const total = computed(() => factions.data.value?.length ?? 0);

// i18n-dynamic: factions.types.*, factions.states.*, factions.relationshipKinds.*, common.visibility.*
const filters = computed(() => {
  const seats = new Map((factions.data.value ?? []).flatMap((faction) => (faction.seat ? [[faction.seat.assetId, faction.seat.name] as const] : [])));
  return [
    { key: "type", label: t("factions.filter.type"), options: FACTION_TYPES.map((value) => ({ value, label: t(`factions.types.${value}`) })) },
    ...(seats.size
      ? [
          {
            key: "seat",
            label: t("factions.filter.seat"),
            options: [...seats].map(([value, label]) => ({ value, label })).sort((left, right) => left.label.localeCompare(right.label)),
          },
        ]
      : []),
    ...(player.value
      ? []
      : [
          {
            key: "state",
            label: t("factions.filter.state"),
            options: FACTION_STATES.map((value) => ({ value, label: t(`factions.states.${value}`) })),
          },
          // Offered once the shares are known; without them nobody can tell who sees a faction.
          ...(shares.data.value
            ? [
                {
                  key: "visibility",
                  label: t("factions.filter.visibility"),
                  options: (["all", "selected", "gm"] as const).map((value) => ({ value, label: t(`common.visibility.${value}.label`) })),
                },
              ]
            : []),
          ...(reputationShown.value
            ? [
                {
                  key: "reputation",
                  label: t("factions.filter.reputation"),
                  // i18n-dynamic: reputation.tiers.*
                  options: [
                    ...[...REPUTATION_TIERS].reverse().map(({ tier }) => ({ value: tier, label: t(`reputation.tiers.${tier}`) })),
                    { value: "none", label: t("factions.filter.noReputation") },
                  ],
                },
              ]
            : []),
          { key: "status", label: t("factions.filter.status"), options: [{ value: "archived", label: t("factions.filter.archived") }] },
        ]),
  ];
});
pruneDerivedFilters(active, () => filters.value, ["seat"]);
const sortOptions = computed(() => [
  { value: "name", label: t("factions.sort.name") },
  { value: "members", label: t("factions.sort.members") },
  ...(reputationShown.value ? [{ value: "reputation", label: t("factions.sort.reputation") }] : []),
  { value: "updated", label: t("factions.sort.updated") },
]);

const columns = computed<TableColumn[]>(() => [
  { key: "name", label: t("factions.columns.name"), width: "36%" },
  { key: "type", label: t("factions.columns.type") },
  // The seat gets its own column only on wide screens (else the table would scroll); below the name otherwise.
  { key: "seat", label: t("factions.columns.seat"), class: "hidden 2xl:table-cell" },
  { key: "leaders", label: t("factions.columns.leaders") },
  // Its own column only on wide screens (else the table would scroll); with the visibility otherwise.
  ...(reputationShown.value ? [{ key: "reputation", label: t("factions.columns.reputation"), class: "hidden xl:table-cell" }] : []),
  ...(player.value ? [] : [{ key: "visibility", label: t("factions.columns.visibility") }]),
]);

const params = computed(() => ({ campaign: segment.value ?? "" }));
const viewRoute = (faction: { id: string }) => ({
  name: player.value ? "player-factions-faction" : "campaign-factions-faction",
  params: { ...params.value, faction: toRefSegment(faction.id) },
  query: route.query,
});
const editRoute = (faction: { id: string }) => ({
  name: "campaign-factions-edit",
  params: { ...params.value, faction: toRefSegment(faction.id) },
  query: route.query,
});
const entryRoute = useEntryRoute(viewRoute, editRoute);
const breadcrumb = computed(() => [
  { label: campaign.value?.name ?? "", to: campaign.value ? campaignHomePath(campaign.value) : "/dashboard" },
  { label: t("factions.title") },
]);

const failure = ref("");
const busy = ref(false);
const refresh = () => queryClient.invalidateQueries({ queryKey: campaignKey(campaignId.value ?? "", "factions") });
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

const archiveMutation = useMutation({ mutationFn: (args: Parameters<typeof archiveFaction>) => archiveFaction(...args) });
const restoreMutation = useMutation({ mutationFn: (args: Parameters<typeof restoreFaction>) => restoreFaction(...args) });

function restore(faction: { id: string; name: string }, assetVersion: number, id: string): Promise<void> {
  return run(async () => {
    await restoreMutation.mutateAsync([id, faction.id, assetVersion]);
    toast.show(t("factions.toast.restored", { name: faction.name }));
  });
}

type FullRow = Extract<FactionListItem, { view: "FULL" }>;
const archiving = ref<FullRow | null>(null);
const archiveOpen = computed({
  get: () => archiving.value !== null,
  set: (open) => {
    if (!open && !busy.value) archiving.value = null;
  },
});
/** Archives the faction in the open dialog, which stays open (busy) until the answer. */
async function confirmArchive(): Promise<void> {
  const faction = archiving.value;
  const id = campaignId.value;
  if (!faction || !id) return;
  // Archiving ends the faction's share, and restoring doesn't bring it back: the toast says so.
  const visibility = visibilityOf(faction);
  const shared = visibility === "all" || visibility === "selected";
  await run(async () => {
    const done = await archiveMutation.mutateAsync([id, faction.id, faction.assetVersion]);
    toast.show(t(shared ? "factions.toast.archivedShareEnded" : "factions.toast.archived", { name: faction.name }), {
      action: { label: t("common.actions.undo"), run: () => restore(faction, done.assetVersion, id) },
    });
  });
  archiving.value = null;
}

function menu(faction: FactionListItem): DropdownItem[] {
  const head: DropdownItem[] = [
    { label: t("factions.actions.view"), icon: "aktion-ansehen", to: viewRoute(faction) },
    ...pinAction.menuItems(faction), ...publishAction.menuItems(faction),
  ];
  const id = campaignId.value;
  if (faction.view !== "FULL" || !writable.value || !id) return head;
  if (faction.status === "ARCHIVED") {
    return can("factions.restore")
      ? [...head, { label: t("factions.actions.restore"), icon: "ui-refresh", action: () => void restore(faction, faction.assetVersion, id) }]
      : head;
  }
  const edit: DropdownItem[] = can("factions.update") ? [{ label: t("factions.actions.edit"), icon: "aktion-bearbeiten", to: editRoute(faction) }] : [];
  return can("factions.delete")
    ? [...head, ...edit, { divider: true }, { label: t("factions.actions.archive"), icon: "orig-truhe", danger: true, action: () => (archiving.value = faction) }]
    : [...head, ...edit];
}

const importMenu = useImportMenu("factions");
</script>

<template>
  <ListPageHeader
    v-bind="importMenu"
    :title="t('factions.title')"
    icon="nav-fraktionen"
    :subtitle="player ? t('factions.playerSubtitle') : t('factions.subtitle')"
    :breadcrumb="breadcrumb"
    :create-label="writable && can('factions.create') ? t('factions.create') : undefined"
    :create-to="{ name: 'campaign-factions-new', params, query: route.query }"
  />

  <CampaignReadOnlyNote
    v-if="!player"
    class="mb-4"
  />
  <ListToolbar
    v-model:query="term"
    v-model:active="active"
    v-model:sort="sort"
    :placeholder="t('factions.search.placeholder')"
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
    v-if="factions.isError.value"
    tone="danger"
  >
    {{ t(errorMessageKey(factions.error.value)) }}
  </InfoNote>
  <template v-else>
    <ResultBar
      v-if="!factions.isPending.value && total > 0"
      v-model:sort="sort"
      :views="false"
      :sort-options="sortOptions"
      :text="filtered ? t('factions.shown', { count: rows.length, total }) : t('factions.count', total, { count: total })"
    />

    <DataTable
      :columns="columns"
      :rows="rows"
      :row-to="entryRoute"
      :caption="t('factions.caption')"
      :loading="factions.isPending.value"
    >
      <template #cell-name="{ row }">
        <div class="flex min-w-0 items-start gap-3">
          <FactionEmblem
            :campaign-id="campaignId ?? ''"
            :cover="coverOf(row)"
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
            <p
              v-if="row.seat"
              class="meta mt-0.5 inline-flex items-center gap-1 2xl:hidden"
            >
              <Icon
                name="nav-orte"
                :size="16"
              />
              {{ row.seat.name }}
            </p>
            <p
              v-if="row.relationships.length"
              class="mt-1 flex flex-wrap gap-1.5"
            >
              <Badge
                v-for="relation in relationsOf(row)"
                :key="relation.linkId"
                :tone="FACTION_RELATIONSHIP_TONE[relation.kind]"
              >
                {{ t("factions.relationshipBadge", { kind: t(`factions.relationshipKinds.${relation.kind}`), name: relation.faction.name }) }}
              </Badge>
              <span
                v-if="moreRelationsOf(row)"
                class="meta"
              >{{ t("factions.moreRelations", { count: moreRelationsOf(row) }) }}</span>
            </p>
          </div>
        </div>
      </template>
      <template #cell-type="{ row }">
        <div class="flex flex-col items-start gap-1">
          <Badge :tone="FACTION_TYPE_TONE[row.type]">
            {{ t(`factions.types.${row.type}`) }}
          </Badge>
          <Badge
            v-if="row.view === 'FULL' && row.state !== 'ACTIVE'"
            :tone="FACTION_STATE_TONE[row.state]"
          >
            {{ t(`factions.states.${row.state}`) }}
          </Badge>
        </div>
      </template>
      <template #cell-seat="{ row }">
        <span
          v-if="row.seat"
          class="inline-flex items-center gap-1.5"
        >
          <Icon
            name="nav-orte"
            :size="16"
            class="shrink-0 text-earth"
          />
          {{ row.seat.name }}
        </span>
        <span
          v-else
          class="text-ink-3"
        >–</span>
      </template>
      <template #cell-leaders="{ row }">
        <span v-if="row.leaders.length">{{ row.leaders.map((leader) => leader.name).join(", ") }}</span>
        <span
          v-else
          class="text-ink-3"
        >–</span>
        <span class="meta num block">{{ t("factions.memberCount", row.memberCount, { count: row.memberCount }) }}</span>
      </template>
      <template #cell-reputation="{ row }">
        <div
          v-if="reputationOf(row)"
          class="flex flex-col items-start gap-1"
        >
          <ReputationTierBadge :tier="reputationOf(row)!.tier" />
          <span class="meta num">{{ pointsText(reputationOf(row)!.points) }}</span>
        </div>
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
          <ReputationTierBadge
            v-if="reputationOf(row)"
            :tier="reputationOf(row)!.tier"
            class="xl:hidden"
          />
          <StatusBadge
            v-if="row.status !== 'ACTIVE'"
            :status="row.status"
          />
        </div>
      </template>
      <template #mobile="{ row }">
        <div class="flex gap-3">
          <FactionEmblem
            :campaign-id="campaignId ?? ''"
            :cover="coverOf(row)"
            :size="52"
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
            <p
              v-if="row.summary"
              class="mt-0.5 line-clamp-2 text-[0.9375rem] leading-snug text-ink-2"
            >
              {{ row.summary }}
            </p>
            <div class="mt-1.5 flex flex-wrap items-center gap-2">
              <Badge :tone="FACTION_TYPE_TONE[row.type]">
                {{ t(`factions.types.${row.type}`) }}
              </Badge>
              <template v-if="row.view === 'FULL'">
                <Badge
                  v-if="row.state !== 'ACTIVE'"
                  :tone="FACTION_STATE_TONE[row.state]"
                >
                  {{ t(`factions.states.${row.state}`) }}
                </Badge>
                <StatusBadge
                  v-if="row.status !== 'ACTIVE'"
                  :status="row.status"
                />
              </template>
              <VisibilityLabel
                v-if="row.view === 'FULL' && visibilityOf(row)"
                :value="visibilityOf(row)!"
                short
                :size="16"
                class="meta"
              />
              <ReputationTierBadge
                v-if="reputationOf(row)"
                :tier="reputationOf(row)!.tier"
              />
            </div>
            <dl class="mt-2 grid grid-cols-[auto_1fr] gap-x-3 gap-y-0.5 text-[0.9375rem]">
              <template v-if="row.seat">
                <dt class="text-ink-2">
                  {{ t("factions.columns.seat") }}
                </dt>
                <dd>{{ row.seat.name }}</dd>
              </template>
              <dt class="text-ink-2">
                {{ t("factions.columns.leaders") }}
              </dt>
              <dd>
                {{ row.leaders.length ? row.leaders.map((leader) => leader.name).join(", ") : "–" }}
                <span class="meta num">· {{ t("factions.memberCount", row.memberCount, { count: row.memberCount }) }}</span>
              </dd>
            </dl>
          </div>
        </div>
      </template>
      <template #actions="{ row }">
        <DropdownMenu
          :items="menu(row)"
          :label="t('factions.actions.menu', { name: row.name })"
        />
      </template>
      <template #empty>
        <EmptyState
          v-if="filtered"
          compact
          icon="aktion-suchen"
          :text="t('factions.emptyFilter')"
        />
        <EmptyState
          v-else
          icon="nav-fraktionen"
          :text="archived ? t('factions.emptyArchived') : player ? t('factions.emptyPlayer') : t('factions.empty')"
        >
          <template
            v-if="writable && !archived && can('factions.create')"
            #action
          >
            <BaseButton
              icon="aktion-hinzufuegen"
              :to="{ name: 'campaign-factions-new', params, query: route.query }"
            >
              {{ t("factions.create") }}
            </BaseButton>
          </template>
        </EmptyState>
      </template>
    </DataTable>
  </template>

  <ModalDialog
    v-model="archiveOpen"
    :title="t('factions.archive.title')"
    :busy="busy"
  >
    <p>{{ t("factions.archive.text", { name: archiving?.name ?? "" }) }}</p>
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
        {{ t("factions.archive.confirm") }}
      </BaseButton>
    </template>
  </ModalDialog>

  <RouterView :key="$route.fullPath" />
</template>
