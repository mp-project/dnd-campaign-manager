<script setup lang="ts">
/**
 * The spells of the campaign's catalog, all of them its own (the ruleset's official ones are
 * copies too). Game master and editors (`/k/<campaign>/kompendium/zauber`) see every one with its
 * release and status, release spells to players, copy any spell into a new draft and
 * archive/restore them. Players (`…/spiel/kompendium/zauber`) see the player view of what
 * they may read. A row opens the spell dialog (`…/:spell`). Search and filters ask the server;
 * the list is ordered by level, then code. The second tab holds the spell lists (`SpellListsView`).
 */
import { toRefSegment } from "@dnd/contracts";
import { useMutation, useQueries, useQuery, useQueryClient } from "@tanstack/vue-query";
import { computed, ref, watch } from "vue";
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
import MediaImage from "@/modules/media/components/MediaImage.vue";
import { assetCoversQuery } from "@/modules/media/queries";
import { useCan } from "@/core/permissions/useCan";
import { useSettledTerm } from "@/core/search/settledTerm";
import { useToast } from "@/core/ui/toast";
import { focusFieldState } from "@/core/ui/editorFocus";
import CampaignReadOnlyNote from "@/modules/campaigns/components/CampaignReadOnlyNote.vue";

import { archiveSpell, forkSpell, restoreSpell, setSpellReleased, type SpellCatalogFilter, type SpellListItem } from "../api";
import SpellsTabs from "../components/SpellsTabs.vue";
import { useSpellFormat } from "../format";
import { SPELL_LEVELS, SPELL_SCHOOL_ICON, SPELL_SCHOOLS } from "../model";
import { LIST_FILTER_MAX, spellListOptionsQuery, spellsQuery } from "../queries";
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
const toast = useToast();
const pinAction = usePinAction("SPELL");
const publishAction = usePublishAction();
const route = useRoute();
const router = useRouter();
const queryClient = useQueryClient();
const { can } = useCan();
const format = useSpellFormat();
const { campaign, campaignId, segment } = useCurrentCampaign();

const player = computed(() => route.meta.area === "player");
const writable = computed(() => !player.value && !campaign.value?.readOnly);

const term = ref("");
const search = useSettledTerm(term);
/** Chosen filter values per filter key (`ListToolbar`). */
const active = ref<Record<string, string[]>>({});
const languages = useLanguageFilter(campaignId);
const chosen = <T extends string>(key: string) => (active.value[key] ?? []) as T[];
/** A yes/no filter: one of the two narrows, both or none mean every spell. */
const yesNo = (key: string) => {
  const values = chosen<"yes" | "no">(key);
  return values.length === 1 ? values[0] === "yes" : undefined;
};

// More lists than the API takes at once: the latest ticked one goes again, and a note says why.
watch(
  () => active.value.list?.length ?? 0,
  (count) => {
    if (count <= LIST_FILTER_MAX) return;
    active.value = { ...active.value, list: active.value.list!.slice(0, LIST_FILTER_MAX) };
    toast.show(t("spells.filter.listMax", { max: LIST_FILTER_MAX }), { tone: "info" });
  },
);

const filter = computed<SpellCatalogFilter & { archived?: boolean }>(() => {
  const level = chosen<string>("level").map(Number);
  const school = chosen<NonNullable<SpellCatalogFilter["school"]>[number]>("school");
  const list = chosen<string>("list");
  const ritual = yesNo("ritual");
  const concentration = yesNo("concentration");
  return {
    ...(search.value ? { search: search.value } : {}),
    ...(level.length ? { level } : {}),
    ...(school.length ? { school } : {}),
    ...(list.length ? { list } : {}),
    ...(ritual !== undefined ? { ritual } : {}),
    ...(concentration !== undefined ? { concentration } : {}),
    ...(chosen("status").includes("archived") ? { archived: true } : {}),
    ...languages.query.value,
  };
});
const spells = useCampaignInfiniteQuery(campaignId, (id) => spellsQuery(id, filter.value), () => languages.ready.value);
/** Where taken-over content came from (official or a marketplace package), marked beside its name. */
const origins = useContentOrigins(campaignId, () => (spells.data.value?.pages ?? []).flatMap((page) => page.data.map((row) => row.assetId)));
const rows = computed<SpellListItem[]>(() => spells.data.value?.pages.flatMap((page) => page.data) ?? []);
const filtered = computed(() => !!search.value || Object.values(active.value).some((values) => values.length > 0) || languages.narrowed.value);
/** The cover pictures, one request per loaded page (a page is within the route's limit). */
const coverPages = useQueries({
  queries: computed(() =>
    campaignId.value
      ? (spells.data.value?.pages ?? []).map((page) => assetCoversQuery(campaignId.value!, page.data.map((row) => row.assetId)))
      : [],
  ),
});
const coverOf = (row: SpellListItem) => {
  for (const page of coverPages.value) {
    const cover = page.data?.get(row.assetId);
    if (cover) return cover;
  }
  return null;
};
const listOptions = useQuery(
  computed(() => ({ ...spellListOptionsQuery(campaignId.value ?? ""), enabled: !!campaignId.value })),
);

// i18n-dynamic: spells.schools.*
const filters = computed(() => [
  { key: "level", label: t("spells.filter.level"), options: SPELL_LEVELS.map((level) => ({ value: String(level), label: format.level(level) })) },
  { key: "school", label: t("spells.filter.school"), options: SPELL_SCHOOLS.map((value) => ({ value, label: t(`spells.schools.${value}`) })) },
  ...((listOptions.data.value?.data.length ?? 0) > 0
    ? [{ key: "list", label: t("spells.filter.list"), options: listOptions.data.value!.data.map((list) => ({ value: list.id, label: list.name })) }]
    : []),
  { key: "ritual", label: t("spells.filter.ritual"), options: [{ value: "yes", label: t("spells.filter.yes") }, { value: "no", label: t("spells.filter.no") }] },
  { key: "concentration", label: t("spells.filter.concentration"), options: [{ value: "yes", label: t("spells.filter.yes") }, { value: "no", label: t("spells.filter.no") }] },
  ...(player.value ? [] : [{ key: "status", label: t("spells.filter.status"), options: [{ value: "archived", label: t("spells.filter.archived") }] }]),
]);

const columns = computed<TableColumn[]>(() => [
  { key: "name", label: t("spells.columns.name"), width: "26%" },
  { key: "level", label: t("spells.columns.level"), class: "text-center" },
  { key: "school", label: t("spells.columns.school") },
  { key: "castingTime", label: t("spells.columns.castingTime") },
  { key: "range", label: t("spells.columns.range") },
  { key: "duration", label: t("spells.columns.duration") },
  // Only on wide screens: below that the table would scroll; the filter and the dialog still show it.
  { key: "lists", label: t("spells.columns.lists"), class: "hidden 2xl:table-cell" },
  ...(player.value ? [] : [{ key: "visibility", label: t("spells.columns.visibility") }]),
]);

const params = computed(() => ({ campaign: segment.value ?? "" }));
const viewRoute = (spell: SpellListItem) => ({
  name: player.value ? "player-spells-spell" : "campaign-spells-spell",
  params: { ...params.value, spell: toRefSegment(spell.id) },
  query: route.query,
});
const editRoute = (spell: { id: string }) => ({
  name: "campaign-spells-edit",
  params: { ...params.value, spell: toRefSegment(spell.id) },
  query: route.query,
});
const breadcrumb = computed(() => [
  { label: campaign.value?.name ?? "", to: campaign.value ? campaignHomePath(campaign.value) : "/dashboard" },
  { label: t("spells.title") },
]);

const failure = ref("");
const refresh = () => queryClient.invalidateQueries({ queryKey: campaignKey(campaignId.value ?? "", "spells") });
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

const releaseMutation = useMutation({ mutationFn: (args: Parameters<typeof setSpellReleased>) => setSpellReleased(...args) });
const forkMutation = useMutation({ mutationFn: (args: Parameters<typeof forkSpell>) => forkSpell(...args) });
const archiveMutation = useMutation({ mutationFn: (args: Parameters<typeof archiveSpell>) => archiveSpell(...args) });
const restoreMutation = useMutation({ mutationFn: (args: Parameters<typeof restoreSpell>) => restoreSpell(...args) });

type FullSpell = Extract<SpellListItem, { view: "FULL" }>;

function release(spell: FullSpell, released: boolean, id: string): Promise<void> {
  return run(async () => {
    await releaseMutation.mutateAsync([id, spell, released]);
    toast.show(t(released ? "spells.toast.released" : "spells.toast.withdrawn", { name: spell.name }));
  });
}
function restore(spell: { id: string; name: string }, assetVersion: number, id: string): Promise<void> {
  return run(async () => {
    await restoreMutation.mutateAsync([id, spell.id, assetVersion]);
    toast.show(t("spells.toast.restored", { name: spell.name }));
  });
}

const archiving = ref<FullSpell | null>(null);
const archiveOpen = computed({
  get: () => archiving.value !== null,
  set: (open) => {
    if (!open) archiving.value = null;
  },
});
async function confirmArchive(): Promise<void> {
  const spell = archiving.value;
  const id = campaignId.value;
  if (!spell || !id) return;
  archiving.value = null;
  await run(async () => {
    const archived = await archiveMutation.mutateAsync([id, spell.id, spell.assetVersion]);
    toast.show(t("spells.toast.archived", { name: spell.name }), {
      action: { label: t("common.actions.undo"), run: () => restore(spell, archived.assetVersion, id) },
    });
  });
}

function menu(spell: SpellListItem): DropdownItem[] {
  const view: DropdownItem = { label: t("spells.actions.view"), icon: "aktion-ansehen", to: viewRoute(spell) };
  // Pinning comes right after looking: it keeps the content open beside the work.
  const head: DropdownItem[] = [view, ...pinAction.menuItems(spell), ...publishAction.menuItems(spell)];
  const id = campaignId.value;
  if (spell.view !== "FULL" || !writable.value || !id) return head;
  if (spell.status === "ARCHIVED") {
    return can("spells.restore")
      ? [...head, { label: t("spells.actions.restore"), icon: "ui-refresh", action: () => void restore(spell, spell.assetVersion, id) }]
      : head;
  }
  return [
    ...head,
    ...(can("spells.update") ? [{ label: t("spells.actions.edit"), icon: "aktion-bearbeiten" as const, to: editRoute(spell) }] : []),
    ...(can("spells.update") && !inLibrary()
      ? [
          spell.releasedToPlayers
            ? { label: t("spells.actions.withdraw"), icon: "ui-eye-off" as const, action: () => void release(spell, false, id) }
            : { label: t("spells.actions.release"), icon: "ui-eye" as const, action: () => void release(spell, true, id) },
        ]
      : []),
    ...(can("spells.fork")
      ? [
          {
            label: t("spells.actions.fork"),
            icon: "ui-file" as const,
            action: () =>
              void run(async () => {
                const copy = await forkMutation.mutateAsync([id, spell.id]);
                toast.show(t("spells.toast.forked", { name: copy.name }));
                // The copy is a draft to change: its editor opens with the name ready to type over.
                await router.push({ ...editRoute(copy), state: focusFieldState() });
              }),
          },
        ]
      : []),
    ...(can("spells.delete")
      ? [{ divider: true } as const, { label: t("spells.actions.archive"), icon: "orig-truhe" as const, danger: true, action: () => (archiving.value = spell) }]
      : []),
  ];
}

/** Who sees the spell: every player once released (or through a released list). */
const visibilityOf = (spell: FullSpell) => (spell.releasedToPlayers ? ("all" as const) : ("gm" as const));

const importMenu = useImportMenu("spells");
</script>

<template>
  <ListPageHeader
    v-bind="importMenu"
    :title="t('spells.title')"
    icon="nav-zauber"
    :subtitle="player ? t('spells.playerSubtitle') : t('spells.subtitle')"
    :breadcrumb="breadcrumb"
    :create-label="writable && can('spells.create') ? t('spells.create') : undefined"
    :create-to="{ name: 'campaign-spells-new', params, query: route.query }"
  />

  <SpellsTabs />

  <CampaignReadOnlyNote
    v-if="!player"
    class="mb-4"
  />
  <ListToolbar
    v-model:query="term"
    v-model:active="active"
    :placeholder="t('spells.search.placeholder')"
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
    v-if="spells.isError.value"
    tone="danger"
  >
    {{ t(errorMessageKey(spells.error.value)) }}
  </InfoNote>
  <template v-else>
    <ResultBar
      v-if="!spells.isPending.value"
      :text="spells.hasNextPage.value ? t('spells.shown', rows.length, { count: rows.length }) : t('spells.count', rows.length, { count: rows.length })"
    />
    <DataTable
      :columns="columns"
      :rows="rows"
      :row-to="viewRoute"
      :caption="t('spells.caption')"
      :loading="spells.isPending.value"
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
              :name="SPELL_SCHOOL_ICON[row.school]"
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
      <template #cell-level="{ row }">
        <Badge
          tone="blue"
          class="num min-w-9 justify-center"
          :title="format.level(row.level)"
        >
          {{ format.levelShort(row.level) }}
        </Badge>
      </template>
      <template #cell-school="{ row }">
        <span class="flex items-center gap-1.5 whitespace-nowrap">
          <Icon
            :name="SPELL_SCHOOL_ICON[row.school]"
            :size="18"
            class="text-brand"
          />
          {{ t(`spells.schools.${row.school}`) }}
        </span>
      </template>
      <template #cell-castingTime="{ row }">
        <span class="whitespace-nowrap">{{ format.castingTime(row) }}</span>
        <Badge
          v-if="row.isRitual"
          tone="outline"
          class="ml-1.5"
          :title="t('spells.ritual')"
        >
          {{ t("spells.ritualShort") }}
        </Badge>
      </template>
      <template #cell-range="{ row }">
        <span class="whitespace-nowrap">{{ format.range(row) }}</span>
      </template>
      <template #cell-duration="{ row }">
        <span class="whitespace-nowrap">{{ format.duration(row) }}</span>
        <Badge
          v-if="row.requiresConcentration"
          tone="outline"
          class="ml-1.5"
          :title="t('spells.concentration')"
        >
          {{ t("spells.concentrationShort") }}
        </Badge>
      </template>
      <template #cell-lists="{ row }">
        <span v-if="row.lists.length">{{ row.lists.map((list) => list.name).join(", ") }}</span>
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
          :label="t('spells.actions.menu', { name: row.name })"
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
              :name="SPELL_SCHOOL_ICON[row.school]"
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
            <p class="meta">
              {{ format.level(row.level) }} · {{ t(`spells.schools.${row.school}`) }}
            </p>
            <p
              v-if="row.summary"
              class="mt-0.5 line-clamp-2 text-ink-2"
            >
              {{ row.summary }}
            </p>
            <dl class="mt-2 grid grid-cols-2 gap-x-4 gap-y-1 text-[0.875rem]">
              <div class="flex items-center gap-1.5">
                <dt>
                  <Icon
                    name="ui-hourglass"
                    :size="16"
                    :label="t('spells.columns.castingTime')"
                  />
                </dt>
                <dd>{{ format.castingTime(row) }}</dd>
              </div>
              <div class="flex items-center gap-1.5">
                <dt>
                  <Icon
                    name="ui-crosshair"
                    :size="16"
                    :label="t('spells.columns.range')"
                  />
                </dt>
                <dd>{{ format.range(row) }}</dd>
              </div>
              <div class="col-span-2 flex items-center gap-1.5">
                <dt>
                  <Icon
                    name="ui-clock"
                    :size="16"
                    :label="t('spells.columns.duration')"
                  />
                </dt>
                <dd>{{ format.fullDuration(row) }}</dd>
              </div>
            </dl>
            <div
              v-if="row.isRitual || (row.view === 'FULL' && row.status !== 'ACTIVE')"
              class="mt-2 flex flex-wrap gap-1.5"
            >
              <Badge
                v-if="row.isRitual"
                tone="outline"
              >
                {{ t("spells.ritual") }}
              </Badge>
              <StatusBadge
                v-if="row.view === 'FULL' && row.status !== 'ACTIVE'"
                :status="row.status"
              />
            </div>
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
          :text="t('spells.emptyFilter')"
        />
        <EmptyState
          v-else
          icon="nav-zauber"
          :text="player ? t('spells.emptyPlayer') : t('spells.empty')"
        >
          <template
            v-if="writable && can('spells.create')"
            #action
          >
            <BaseButton
              icon="aktion-hinzufuegen"
              :to="{ name: 'campaign-spells-new', params, query: route.query }"
            >
              {{ t("spells.create") }}
            </BaseButton>
          </template>
        </EmptyState>
      </template>
    </DataTable>
    <div
      v-if="spells.hasNextPage.value"
      class="mt-4 flex justify-center"
    >
      <BaseButton
        :loading="spells.isFetchingNextPage.value"
        @click="spells.fetchNextPage()"
      >
        {{ t("spells.loadMore") }}
      </BaseButton>
    </div>
  </template>

  <ModalDialog
    v-model="archiveOpen"
    :title="t('spells.archive.title')"
    :busy="busy"
  >
    <p>{{ t("spells.archive.text", { name: archiving?.name ?? "" }) }}</p>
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
