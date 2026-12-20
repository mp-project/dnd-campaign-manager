<script setup lang="ts">
/**
 * "Entdeckungen" of the player view (`/k/<campaign>/spiel/entdeckungen`): everything the game
 * master revealed to the player, in one table instead of one page per kind. Tabs filter by kind
 * (`?art=orte` …, each with its count), the search by name, the sort by when it was discovered.
 * "Entdeckt" names the session it happened in (by the chronicle's time rule) and the date. On
 * wide screens a click on a row shows the content beside the table (`DiscoveryPreview`); the
 * name opens its dialog everywhere. Shares coming and going reach the page live (`content-shares`).
 */
import { computed, ref, watch } from "vue";
import { useRoute } from "vue-router";

import Icon from "@/components/base/Icon.vue";
import IconButton from "@/components/base/IconButton.vue";
import DataTable, { type TableColumn } from "@/components/data/DataTable.vue";
import EmptyState from "@/components/page/EmptyState.vue";
import InfoNote from "@/components/page/InfoNote.vue";
import ListToolbar from "@/components/page/ListToolbar.vue";
import PageHeader from "@/components/page/PageHeader.vue";
import PaginationBar from "@/components/page/PaginationBar.vue";
import ResultBar from "@/components/page/ResultBar.vue";
import TabNav, { type TabItem } from "@/components/page/TabNav.vue";
import { errorMessageKey } from "@/core/api/errors";
import { campaignHomePath, useCurrentCampaign } from "@/core/campaign/campaign";
import { useCampaignQuery } from "@/core/campaign/campaignQuery";
import { useContentOpener } from "@/core/content/contentOpener";
import { useAppI18n } from "@/core/i18n";
import { useFormat } from "@/core/i18n/format";
import { foldText } from "@/core/search/settledTerm";
import { sessionAt } from "@/modules/sessions/model";
import { sessionsQuery } from "@/modules/sessions/queries";
import { useSessionFormat } from "@/modules/sessions/format";

import DiscoveryPreview from "../components/DiscoveryPreview.vue";
import { DISCOVERY_KINDS, type Discovery, useDiscoveries } from "../discoveries";

const { t } = useAppI18n();
const { date } = useFormat();
const route = useRoute();
const opener = useContentOpener();
const sessionFormat = useSessionFormat();
const { campaign, campaignId } = useCurrentCampaign();
const id = computed(() => campaignId.value ?? "");
const { player, discoveries, pending, failure } = useDiscoveries(id);
const sessions = useCampaignQuery(id, (value) => sessionsQuery(value));

const breadcrumb = computed(() =>
  campaign.value
    ? [{ label: campaign.value.name, to: campaignHomePath(campaign.value) }, { label: t("content-shares.discoveries.title") }]
    : [],
);

/** The kind in the address; an unknown word shows everything. */
const kind = computed(() => DISCOVERY_KINDS.find((entry) => entry.slug === route.query.art) ?? null);
const term = ref("");
const sort = ref<"newest" | "oldest">("newest");
const page = ref(1);
const perPage = ref(25);
watch([kind, term, sort, perPage], () => (page.value = 1));

const sortOptions = computed(() => [
  { value: "newest", label: t("content-shares.discoveries.sort.newest") },
  { value: "oldest", label: t("content-shares.discoveries.sort.oldest") },
]);
const sortModel = computed({
  get: () => sort.value as string,
  set: (value: string) => (sort.value = value === "oldest" ? "oldest" : "newest"),
});

/** One piece of content's kind, in the singular (the tabs name the kinds in the plural). */
const kindLabel = (assetType: string) => {
  // i18n-dynamic: content-shares.discoveries.kind.*
  const known = DISCOVERY_KINDS.find((entry) => entry.assetType === assetType);
  if (known) return t(`content-shares.discoveries.kind.${known.assetType}`);
  const found = opener.kindOf({ assetType });
  return found ? t(found.label) : "";
};
const pluralOf = (assetType: string) => {
  const found = opener.kindOf({ assetType });
  return found ? t(found.label) : "";
};
const tabs = computed<TabItem[]>(() => {
  const params = { campaign: route.params.campaign as string };
  const count = (assetType: string | null) =>
    discoveries.value.filter((entry) => !assetType || entry.asset.assetType === assetType).length;
  return [
    {
      id: "all",
      label: t("content-shares.discoveries.tab", { label: t("content-shares.discoveries.all"), count: count(null) }),
      fanIcon: "nav-entdeckungen",
      to: { name: "player-discoveries", params },
    },
    ...DISCOVERY_KINDS.filter((entry) => count(entry.assetType) > 0 || kind.value?.slug === entry.slug).map((entry) => ({
      id: entry.slug,
      label: t("content-shares.discoveries.tab", { label: pluralOf(entry.assetType), count: count(entry.assetType) }),
      fanIcon: opener.kindOf({ assetType: entry.assetType })?.icon,
      to: { name: "player-discoveries", params, query: { art: entry.slug } },
    })),
  ];
});

const ofKind = computed(() =>
  kind.value ? discoveries.value.filter((entry) => entry.asset.assetType === kind.value!.assetType) : discoveries.value,
);
const filtered = computed(() => {
  const needle = foldText(term.value.trim());
  const found = needle ? ofKind.value.filter((entry) => foldText(entry.asset.title).includes(needle)) : ofKind.value;
  return sort.value === "newest" ? found : [...found].reverse();
});
const pages = computed(() => Math.max(1, Math.ceil(filtered.value.length / perPage.value)));
const rows = computed(() => filtered.value.slice((page.value - 1) * perPage.value, page.value * perPage.value));

/** The row shown beside the table: the one clicked while it is listed, else the first. */
const chosenId = ref<string | null>(null);
const selected = computed<Discovery | null>(
  () => rows.value.find((entry) => entry.id === chosenId.value) ?? rows.value[0] ?? null,
);

const columns = computed<TableColumn[]>(() => [
  { key: "name", label: t("content-shares.discoveries.columns.name") },
  { key: "kind", label: t("content-shares.discoveries.columns.kind"), width: "10rem" },
  { key: "when", label: t("content-shares.discoveries.columns.when"), width: "14rem" },
]);

/** The session it happened in (or between sessions) and the day. */
function whenOf(entry: Discovery): { session: string; date: string } {
  const session = sessionAt(sessions.data.value ?? [], entry.at);
  return {
    session: session ? sessionFormat.label(session) : t("content-shares.discoveries.between"),
    date: date(entry.at, "date"),
  };
}
const assetOf = (entry: Discovery) => ({ id: entry.asset.id, assetType: entry.asset.assetType });
</script>

<template>
  <PageHeader
    :title="t('content-shares.discoveries.title')"
    icon="nav-entdeckungen"
    :subtitle="player ? t('content-shares.discoveries.subtitle') : t('content-shares.discoveries.subtitleGameMaster')"
    :breadcrumb="breadcrumb"
  />

  <ListToolbar
    v-model:query="term"
    :placeholder="t('content-shares.discoveries.search')"
  />
  <TabNav
    :tabs="tabs"
    :label="t('content-shares.discoveries.kinds')"
    variant="plain"
  />

  <InfoNote
    v-if="failure"
    tone="danger"
  >
    {{ t(errorMessageKey(failure)) }}
  </InfoNote>
  <EmptyState
    v-else-if="!pending && discoveries.length === 0"
    icon="nav-entdeckungen"
    :text="player ? t('content-shares.discoveries.empty') : t('content-shares.discoveries.emptyGameMaster')"
  />
  <template v-else>
    <ResultBar
      v-if="!pending"
      v-model:sort="sortModel"
      :sort-options="sortOptions"
      :text="t('content-shares.discoveries.count', filtered.length, { count: filtered.length })"
    />
    <div class="grid gap-6 xl:grid-cols-[minmax(0,1fr)_26rem]">
      <div class="min-w-0">
        <DataTable
          :columns="columns"
          :rows="rows"
          :caption="t('content-shares.discoveries.caption')"
          :loading="pending"
          selectable
          :selected-id="selected?.id ?? null"
          @select="chosenId = $event.id"
        >
          <template #empty>
            {{ t("content-shares.discoveries.emptyFilter") }}
          </template>
          <template #cell-name="{ row }">
            <span class="flex min-w-0 items-center gap-3">
              <Icon
                :name="opener.kindOf(row.asset)?.icon ?? 'nav-entdeckungen'"
                :size="24"
                class="shrink-0 text-gold"
              />
              <button
                v-if="opener.canOpen(assetOf(row))"
                type="button"
                class="name-link min-w-0 truncate text-left text-[1.0625rem] hover:underline"
                @click="opener.open(assetOf(row))"
              >
                {{ row.asset.title }}
              </button>
              <span
                v-else
                class="min-w-0 truncate font-semibold text-heading"
              >{{ row.asset.title }}</span>
            </span>
          </template>
          <template #cell-kind="{ row }">
            {{ kindLabel(row.asset.assetType) }}
          </template>
          <template #cell-when="{ row }">
            <time
              class="flex flex-col whitespace-nowrap"
              :datetime="row.at"
            >
              <span>{{ whenOf(row).session }}</span>
              <span class="meta num">{{ whenOf(row).date }}</span>
            </time>
          </template>
          <template #actions="{ row }">
            <IconButton
              v-if="opener.canOpen(assetOf(row))"
              icon="aktion-ansehen"
              :label="t('content-shares.discoveries.openNamed', { name: row.asset.title })"
              variant="ghost"
              @click="opener.open(assetOf(row))"
            />
          </template>
          <template #mobile="{ row }">
            <div class="flex items-start gap-3">
              <Icon
                :name="opener.kindOf(row.asset)?.icon ?? 'nav-entdeckungen'"
                :size="28"
                class="mt-0.5 shrink-0 text-gold"
              />
              <div class="min-w-0 flex-1">
                <button
                  v-if="opener.canOpen(assetOf(row))"
                  type="button"
                  class="name-link text-left text-[1.0625rem]"
                  @click="opener.open(assetOf(row))"
                >
                  {{ row.asset.title }}
                </button>
                <span
                  v-else
                  class="font-semibold text-heading"
                >{{ row.asset.title }}</span>
                <p class="meta">
                  {{ kindLabel(row.asset.assetType) }}
                </p>
                <p class="meta num">
                  {{ t("content-shares.discoveries.when", whenOf(row)) }}
                </p>
              </div>
            </div>
          </template>
        </DataTable>
        <PaginationBar
          v-if="pages > 1"
          v-model="page"
          v-model:per-page="perPage"
          class="mt-4"
          :pages="pages"
          :total="filtered.length"
        />
      </div>
      <div class="hidden xl:block">
        <DiscoveryPreview
          v-if="selected && id"
          :key="selected.id"
          class="sticky top-4"
          :campaign-id="id"
          :discovery="selected"
        />
      </div>
    </div>
  </template>
</template>
