<script setup lang="ts">
/**
 * The monsters of the campaign. Game master and editors (`/k/<campaign>/welt/monster`) see every
 * monster with challenge rating, armor class, hit points, what players know and who sees it (its
 * share), and archive/restore; players (`…/spiel/monster`) see the monsters shared with them, as
 * far as their knowledge level tells. Search and filters narrow the list; a row opens the dialog
 * (`…/:monster`).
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
import { useFormat } from "@/core/i18n/format";
import { useCan } from "@/core/permissions/useCan";
import { foldText } from "@/core/search/settledTerm";
import { focusFieldState } from "@/core/ui/editorFocus";
import { useToast } from "@/core/ui/toast";
import ContentLanguageSwitch from "@/modules/campaign-settings/components/ContentLanguageSwitch.vue";
import { useLanguageFilter } from "@/modules/campaign-settings/contentLanguage";
import type { Visibility } from "@/core/ui/visibility";
import CampaignReadOnlyNote from "@/modules/campaigns/components/CampaignReadOnlyNote.vue";
import { contentSharesQuery } from "@/modules/content-shares/queries";
import { assetCoversQuery } from "@/modules/media/queries";

import { useRuleLabels } from "@/core/rules/ruleLabels";
import { CREATURE_TYPES } from "@/core/rules/vocabulary";

import { archiveMonster, duplicateMonster, type MonsterListItem, restoreMonster } from "../api";
import MonsterImage from "../components/MonsterImage.vue";
import { useMonsterFormat } from "../format";
import {
  CHALLENGE_RANGES,
  compareMonsters,
  CREATURE_TYPE_TONE,
  MONSTER_HABITATS,
  MONSTER_KNOWLEDGE_LEVELS,
  MONSTER_KNOWLEDGE_TONE,
  monsterMatches,
} from "../model";
import { monstersQuery } from "../queries";
import { useImportMenu } from "@/modules/import-export/importEntry";
import { usePublishAction } from "@/modules/marketplace/publishAction";
import OriginBadge from "@/modules/import-export/components/OriginBadge.vue";
import { useContentOrigins } from "@/modules/import-export/origins";

const { t } = useAppI18n();
const errorText = useErrorText();
const toast = useToast();
const pinAction = usePinAction("MONSTER");
const publishAction = usePublishAction();
const rules = useRuleLabels();
const monsterFormat = useMonsterFormat();
const format = useFormat();
const route = useRoute();
const router = useRouter();
const queryClient = useQueryClient();
const { can } = useCan();
const { campaign, campaignId, segment } = useCurrentCampaign();

const player = computed(() => route.meta.area === "player");
const writable = computed(() => !player.value && !campaign.value?.readOnly);

const term = ref("");
/** Chosen filter values per filter key (`ListToolbar`). */
const active = ref<Record<string, string[]>>({});
const languages = useLanguageFilter(campaignId);
const chosen = (key: string) => active.value[key] ?? [];
const archived = computed(() => chosen("status").includes("archived"));
const sort = ref("name");

const monsters = useCampaignQuery(campaignId, (id) => monstersQuery(id, { archived: archived.value, ...languages.query.value }), () => languages.ready.value);
/** Where taken-over content came from (official or a marketplace package), marked beside its name. */
const origins = useContentOrigins(campaignId, () => (monsters.data.value ?? []).map((row) => row.assetId));
/** Who sees a monster is its share; only game master and editors ask. */
const shares = useCampaignQuery(campaignId, (id) => contentSharesQuery(id), () => !player.value);

/** The emblems, one request per hundred monsters (the route's limit). */
const COVER_BATCH = 100;
const coverPages = useQueries({
  queries: computed(() => {
    const id = campaignId.value;
    const ids = (monsters.data.value ?? []).map((monster) => monster.assetId);
    if (!id) return [];
    return Array.from({ length: Math.ceil(ids.length / COVER_BATCH) }, (_, page) =>
      assetCoversQuery(id, ids.slice(page * COVER_BATCH, (page + 1) * COVER_BATCH)),
    );
  }),
});
const coverOf = (monster: MonsterListItem) => {
  for (const page of coverPages.value) {
    const cover = page.data?.get(monster.assetId);
    if (cover) return cover;
  }
  return null;
};

/** Who sees a monster (its share); null until the shares are known, so nothing claims "game master only" too early. */
const visibilityOf = (monster: MonsterListItem): Visibility | null => {
  const known = shares.data.value;
  if (!known) return null;
  const share = known.get(monster.assetId);
  return !share ? "gm" : share.audience === "ALL_PLAYERS" ? "all" : "selected";
};

/** Search or a filter narrows the list ("Archiviert" chooses another list, it narrows nothing). */
const filtered = computed(() => !!term.value.trim() || Object.entries(active.value).some(([key, values]) => key !== "status" && values.length > 0) || languages.narrowed.value);
const rows = computed(() => {
  const criteria = {
    needle: foldText(term.value.trim()),
    types: chosen("type"),
    challenge: chosen("challenge"),
    habitats: chosen("habitat"),
    knowledge: chosen("knowledge"),
    visibility: chosen("visibility"),
    visibilityOf,
  };
  return (monsters.data.value ?? []).filter((monster) => monsterMatches(monster, criteria)).sort(compareMonsters(sort.value));
});
const total = computed(() => monsters.data.value?.length ?? 0);

// i18n-dynamic: monsters.habitats.*, monsters.knowledge.*, monsters.challengeRanges.*, common.visibility.*
const filters = computed(() => [
  { key: "type", label: t("monsters.filter.type"), options: CREATURE_TYPES.map((value) => ({ value, label: rules.creatureType(value) })) },
  { key: "challenge", label: t("monsters.filter.challenge"), options: CHALLENGE_RANGES.map((value) => ({ value, label: t(`monsters.challengeRanges.${value}`) })) },
  { key: "habitat", label: t("monsters.filter.habitat"), options: MONSTER_HABITATS.map((value) => ({ value, label: t(`monsters.habitats.${value}`) })) },
  ...(player.value
    ? []
    : [
        {
          key: "knowledge",
          label: t("monsters.filter.knowledge"),
          options: MONSTER_KNOWLEDGE_LEVELS.map((value) => ({ value, label: t(`monsters.knowledge.${value}`) })),
        },
        // Offered once the shares are known; without them nobody can tell who sees a monster.
        ...(shares.data.value
          ? [
              {
                key: "visibility",
                label: t("monsters.filter.visibility"),
                options: (["all", "selected", "gm"] as const).map((value) => ({ value, label: t(`common.visibility.${value}.label`) })),
              },
            ]
          : []),
        { key: "status", label: t("monsters.filter.status"), options: [{ value: "archived", label: t("monsters.filter.archived") }] },
      ]),
]);
const sortOptions = computed(() => [
  { value: "name", label: t("monsters.sort.name") },
  { value: "challenge", label: t("monsters.sort.challenge") },
  { value: "updated", label: t("monsters.sort.updated") },
]);

const columns = computed<TableColumn[]>(() => [
  { key: "name", label: t("monsters.columns.name"), width: "34%" },
  { key: "type", label: t("monsters.columns.type") },
  { key: "challenge", label: t("monsters.columns.challenge"), class: "text-center" },
  ...(player.value ? [] : [{ key: "stats", label: t("monsters.columns.stats") }]),
  // Habitats get their own column only on wide screens (else the table would scroll).
  { key: "habitats", label: t("monsters.columns.habitats"), class: "hidden 2xl:table-cell" },
  ...(player.value ? [] : [{ key: "visibility", label: t("monsters.columns.visibility") }]),
]);

/** Habitats as one phrase; players see none before the monster is known. */
const habitatsOf = (monster: MonsterListItem) => (monster.habitats ?? []).map((habitat) => t(`monsters.habitats.${habitat}`)).join(", ");

const params = computed(() => ({ campaign: segment.value ?? "" }));
const viewRoute = (monster: { id: string }) => ({
  name: player.value ? "player-monsters-monster" : "campaign-monsters-monster",
  params: { ...params.value, monster: toRefSegment(monster.id) },
  query: route.query,
});
const editRoute = (monster: { id: string }) => ({
  name: "campaign-monsters-edit",
  params: { ...params.value, monster: toRefSegment(monster.id) },
  query: route.query,
});
const breadcrumb = computed(() => [
  { label: campaign.value?.name ?? "", to: campaign.value ? campaignHomePath(campaign.value) : "/dashboard" },
  { label: t("monsters.title") },
]);

const failure = ref("");
const busy = ref(false);
const refresh = () => queryClient.invalidateQueries({ queryKey: campaignKey(campaignId.value ?? "", "monsters") });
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

const archiveMutation = useMutation({ mutationFn: (args: Parameters<typeof archiveMonster>) => archiveMonster(...args) });
const restoreMutation = useMutation({ mutationFn: (args: Parameters<typeof restoreMonster>) => restoreMonster(...args) });
const duplicateMutation = useMutation({ mutationFn: (args: Parameters<typeof duplicateMonster>) => duplicateMonster(...args) });

/** Copies a monster with its stat block, loot and pictures; the copy's editor opens with the name ready to type over. */
function duplicate(monster: { id: string }, id: string): Promise<void> {
  return run(async () => {
    const copy = await duplicateMutation.mutateAsync([id, monster.id]);
    toast.show(t("monsters.toast.duplicated", { name: copy.name }));
    await router.push({ ...editRoute(copy), state: focusFieldState() });
  });
}

function restore(monster: { id: string; name: string }, assetVersion: number, id: string): Promise<void> {
  return run(async () => {
    await restoreMutation.mutateAsync([id, monster.id, assetVersion]);
    toast.show(t("monsters.toast.restored", { name: monster.name }));
  });
}

type FullRow = Extract<MonsterListItem, { view: "FULL" }>;
const archiving = ref<FullRow | null>(null);
const archiveOpen = computed({
  get: () => archiving.value !== null,
  set: (open) => {
    if (!open && !busy.value) archiving.value = null;
  },
});
/** Archives the monster in the open dialog, which stays open (busy) until the answer. */
async function confirmArchive(): Promise<void> {
  const monster = archiving.value;
  const id = campaignId.value;
  if (!monster || !id) return;
  // Archiving ends the monster's share, and restoring doesn't bring it back: the toast says so.
  const visibility = visibilityOf(monster);
  const shared = visibility === "all" || visibility === "selected";
  await run(async () => {
    const done = await archiveMutation.mutateAsync([id, monster.id, monster.assetVersion]);
    toast.show(t(shared ? "monsters.toast.archivedShareEnded" : "monsters.toast.archived", { name: monster.name }), {
      action: { label: t("common.actions.undo"), run: () => restore(monster, done.assetVersion, id) },
    });
  });
  archiving.value = null;
}

function menu(monster: MonsterListItem): DropdownItem[] {
  const head: DropdownItem[] = [
    { label: t("monsters.actions.view"), icon: "aktion-ansehen", to: viewRoute(monster) },
    ...pinAction.menuItems(monster), ...publishAction.menuItems(monster),
  ];
  const id = campaignId.value;
  if (monster.view !== "FULL" || !writable.value || !id) return head;
  if (monster.status === "ARCHIVED") {
    return can("monsters.restore")
      ? [...head, { label: t("monsters.actions.restore"), icon: "ui-refresh", action: () => void restore(monster, monster.assetVersion, id) }]
      : head;
  }
  const edit: DropdownItem[] = can("monsters.update") ? [{ label: t("monsters.actions.edit"), icon: "aktion-bearbeiten", to: editRoute(monster) }] : [];
  const copy: DropdownItem[] = can("monsters.create")
    ? [{ label: t("monsters.actions.duplicate"), icon: "orig-buecher", action: () => void duplicate(monster, id) }]
    : [];
  return can("monsters.delete")
    ? [...head, ...edit, ...copy, { divider: true }, { label: t("monsters.actions.archive"), icon: "orig-truhe", danger: true, action: () => (archiving.value = monster) }]
    : [...head, ...edit, ...copy];
}

const importMenu = useImportMenu("monsters");
</script>

<template>
  <ListPageHeader
    v-bind="importMenu"
    :title="t('monsters.title')"
    icon="nav-monster"
    :subtitle="player ? t('monsters.playerSubtitle') : t('monsters.subtitle')"
    :breadcrumb="breadcrumb"
    :create-label="writable && can('monsters.create') ? t('monsters.create') : undefined"
    :create-to="{ name: 'campaign-monsters-new', params, query: route.query }"
  />

  <CampaignReadOnlyNote
    v-if="!player"
    class="mb-4"
  />
  <ListToolbar
    v-model:query="term"
    v-model:active="active"
    v-model:sort="sort"
    :placeholder="t('monsters.search.placeholder')"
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
    v-if="monsters.isError.value"
    tone="danger"
  >
    {{ t(errorMessageKey(monsters.error.value)) }}
  </InfoNote>
  <template v-else>
    <ResultBar
      v-if="!monsters.isPending.value && total > 0"
      v-model:sort="sort"
      :views="false"
      :sort-options="sortOptions"
      :text="filtered ? t('monsters.shown', { count: rows.length, total }) : t('monsters.count', total, { count: total })"
    />

    <DataTable
      :columns="columns"
      :rows="rows"
      :row-to="viewRoute"
      :caption="t('monsters.caption')"
      :loading="monsters.isPending.value"
    >
      <template #cell-name="{ row }">
        <div class="flex min-w-0 items-start gap-3">
          <MonsterImage
            :campaign-id="campaignId ?? ''"
            :cover="coverOf(row)"
          />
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
              v-if="habitatsOf(row)"
              class="meta mt-0.5 2xl:hidden"
            >
              {{ habitatsOf(row) }}
            </p>
          </div>
        </div>
      </template>
      <template #cell-type="{ row }">
        <div class="flex flex-col items-start gap-1">
          <Badge :tone="CREATURE_TYPE_TONE[row.creatureType] ?? 'neutral'">
            {{ rules.creatureType(row.creatureType) }}
          </Badge>
          <span class="meta">{{ rules.size(row.size) }}</span>
        </div>
      </template>
      <template #cell-challenge="{ row }">
        <span
          v-if="row.challengeRating !== null"
          class="num text-[1.0625rem]"
        >{{ row.challengeRating }}</span>
        <span
          v-else
          class="text-ink-3"
        >–</span>
        <span
          v-if="row.view === 'FULL'"
          class="meta num block"
        >{{ t("monsters.experience", { count: format.number(row.experience) }) }}</span>
      </template>
      <template #cell-stats="{ row }">
        <span
          v-if="row.view === 'FULL'"
          class="num inline-flex items-center gap-3"
        >
          <span class="inline-flex items-center gap-1">
            <Icon
              name="ui-shield"
              :size="16"
              :label="t('actors.statBlock.armorClass')"
            />{{ row.armorClass }}
          </span>
          <span class="inline-flex items-center gap-1">
            <Icon
              name="ui-heart"
              :size="16"
              class="text-brand"
              :label="t('actors.statBlock.hitPoints')"
            />{{ row.hitPoints ?? "–" }}
          </span>
        </span>
      </template>
      <template #cell-habitats="{ row }">
        <span v-if="habitatsOf(row)">{{ habitatsOf(row) }}</span>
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
          <Badge
            v-if="visibilityOf(row) && visibilityOf(row) !== 'gm'"
            :tone="MONSTER_KNOWLEDGE_TONE[row.knowledge]"
          >
            {{ t(`monsters.knowledge.${row.knowledge}`) }}
          </Badge>
          <StatusBadge
            v-if="row.status !== 'ACTIVE'"
            :status="row.status"
          />
        </div>
      </template>
      <template #mobile="{ row }">
        <div class="flex gap-3">
          <MonsterImage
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
              <Badge :tone="CREATURE_TYPE_TONE[row.creatureType] ?? 'neutral'">
                {{ rules.creatureType(row.creatureType) }}
              </Badge>
              <template v-if="row.view === 'FULL'">
                <StatusBadge
                  v-if="row.status !== 'ACTIVE'"
                  :status="row.status"
                />
                <VisibilityLabel
                  v-if="visibilityOf(row)"
                  :value="visibilityOf(row)!"
                  short
                  :size="16"
                  class="meta"
                />
              </template>
            </div>
            <dl class="num mt-2 flex flex-wrap gap-x-4 gap-y-1 text-[0.9375rem]">
              <div
                v-if="row.challengeRating !== null"
                class="flex gap-1"
              >
                <dt class="text-ink-2">
                  {{ t("monsters.columns.challengeShort") }}
                </dt>
                <dd class="font-semibold">
                  {{ row.view === "FULL" ? monsterFormat.challenge(row.challengeRating, row.experience) : row.challengeRating }}
                </dd>
              </div>
              <template v-if="row.view === 'FULL'">
                <div class="flex items-center gap-1">
                  <dt>
                    <Icon
                      name="ui-shield"
                      :size="16"
                      :label="t('actors.statBlock.armorClass')"
                    />
                  </dt>
                  <dd>{{ row.armorClass }}</dd>
                </div>
                <div class="flex items-center gap-1">
                  <dt>
                    <Icon
                      name="ui-heart"
                      :size="16"
                      class="text-brand"
                      :label="t('actors.statBlock.hitPoints')"
                    />
                  </dt>
                  <dd>{{ row.hitPoints ?? "–" }}</dd>
                </div>
              </template>
            </dl>
          </div>
        </div>
      </template>
      <template #actions="{ row }">
        <DropdownMenu
          :items="menu(row)"
          :label="t('monsters.actions.menu', { name: row.name })"
        />
      </template>
      <template #empty>
        <EmptyState
          v-if="filtered"
          compact
          icon="aktion-suchen"
          :text="t('monsters.emptyFilter')"
        />
        <EmptyState
          v-else
          icon="nav-monster"
          :text="archived ? t('monsters.emptyArchived') : player ? t('monsters.emptyPlayer') : t('monsters.empty')"
        >
          <template
            v-if="writable && !archived && can('monsters.create')"
            #action
          >
            <BaseButton
              icon="aktion-hinzufuegen"
              :to="{ name: 'campaign-monsters-new', params, query: route.query }"
            >
              {{ t("monsters.create") }}
            </BaseButton>
          </template>
        </EmptyState>
      </template>
    </DataTable>
  </template>

  <ModalDialog
    v-model="archiveOpen"
    :title="t('monsters.archive.title')"
    :busy="busy"
  >
    <p>{{ t("monsters.archive.text", { name: archiving?.name ?? "" }) }}</p>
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
        {{ t("monsters.archive.confirm") }}
      </BaseButton>
    </template>
  </ModalDialog>

  <RouterView :key="$route.fullPath" />
</template>
