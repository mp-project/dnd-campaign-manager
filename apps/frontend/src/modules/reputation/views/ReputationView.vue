<script setup lang="ts">
/**
 * Welt › Ruf (game master and editors, `/k/<campaign>/welt/ruf`): the group's reputation with
 * factions, persons and regions. Each row names whom, the points with their tier, how they went and
 * the last change; the newest changes of the campaign stand above. "Konto eröffnen" opens an account;
 * a row opens its dialog (`…/:account`) with the changes. While the campaign keeps no reputation
 * the page says so and leads to the setting.
 */
import { parseRefSegment, toRefSegment } from "@dnd/contracts";
import { computed, ref } from "vue";
import { useRoute, useRouter } from "vue-router";

import Icon from "@/components/base/Icon.vue";
import BaseButton from "@/components/base/BaseButton.vue";
import DataTable, { type TableColumn } from "@/components/data/DataTable.vue";
import EmptyState from "@/components/page/EmptyState.vue";
import InfoNote from "@/components/page/InfoNote.vue";
import ListPageHeader from "@/components/page/ListPageHeader.vue";
import ListToolbar from "@/components/page/ListToolbar.vue";
import ResultBar from "@/components/page/ResultBar.vue";
import SectionCard from "@/components/page/SectionCard.vue";
import { campaignHomePath, useCurrentCampaign } from "@/core/campaign/campaign";
import { useCampaignQuery } from "@/core/campaign/campaignQuery";
import { useAppI18n } from "@/core/i18n";
import { useFormat } from "@/core/i18n/format";
import { useCan } from "@/core/permissions/useCan";
import { foldText } from "@/core/search/settledTerm";
import CampaignReadOnlyNote from "@/modules/campaigns/components/CampaignReadOnlyNote.vue";

import type { ReputationAccountItem } from "../api";
import CreateReputationAccountDialog from "../components/CreateReputationAccountDialog.vue";
import ReputationMeter from "../components/ReputationMeter.vue";
import ReputationTrend from "../components/ReputationTrend.vue";
import { isReputationDisabled, useReputationErrorText } from "../errors";
import { REPUTATION_TIERS, SUBJECT_ICONS, SUBJECT_TYPES } from "../model";
import { useReputationPoints } from "../points";
import { recentReputationQuery, reputationAccountsQuery } from "../queries";

const { t } = useAppI18n();
const format = useFormat();
const pointsText = useReputationPoints();
const errorText = useReputationErrorText();
const route = useRoute();
const router = useRouter();
const { can } = useCan();
const { campaign, campaignId, segment } = useCurrentCampaign();

const writable = computed(() => !campaign.value?.readOnly && can("reputation.change"));

const accounts = useCampaignQuery(campaignId, (id) => reputationAccountsQuery(id));
const recent = useCampaignQuery(campaignId, (id) => recentReputationQuery(id));
const disabled = computed(() => isReputationDisabled(accounts.error.value));

const term = ref("");
const active = ref<Record<string, string[]>>({});
const chosen = (key: string) => active.value[key] ?? [];
// Best standing first, the enemies at the end.
const sort = ref("points");

// i18n-dynamic: reputation.subjectTypes.*, reputation.tiers.*
const filters = computed(() => [
  { key: "type", label: t("reputation.filter.type"), options: SUBJECT_TYPES.map((value) => ({ value, label: t(`reputation.subjectTypes.${value}`) })) },
  { key: "tier", label: t("reputation.filter.tier"), options: REPUTATION_TIERS.map(({ tier }) => ({ value: tier, label: t(`reputation.tiers.${tier}`) })) },
]);
const sortOptions = computed(() => [
  { value: "name", label: t("reputation.sort.name") },
  { value: "points", label: t("reputation.sort.points") },
  { value: "updated", label: t("reputation.sort.updated") },
]);

/** What a change says about itself: its note, or that it took another one back. */
const noteOf = (entry: { note: string | null; reversesEntryId: string | null; causedBy: { name: string } | null }) =>
  entry.note ??
  (entry.reversesEntryId
    ? t("reputation.sources.REVERSAL")
    : entry.causedBy
      ? t("reputation.sources.shareFrom", { name: entry.causedBy.name })
      : "");
const lastChangeOf = (account: ReputationAccountItem) => account.lastEntry?.createdAt ?? account.createdAt;
const filtered = computed(() => !!term.value.trim() || Object.values(active.value).some((values) => values.length > 0));
const rows = computed(() => {
  const needle = foldText(term.value.trim());
  const types = chosen("type");
  const tiers = chosen("tier");
  const compare: (left: ReputationAccountItem, right: ReputationAccountItem) => number =
    sort.value === "points"
      ? (left, right) => right.points - left.points || left.subject.name.localeCompare(right.subject.name)
      : sort.value === "updated"
        ? (left, right) => lastChangeOf(right).localeCompare(lastChangeOf(left))
        : (left, right) => left.subject.name.localeCompare(right.subject.name);
  return (accounts.data.value ?? [])
    .filter(
      (account) =>
        (!needle || foldText(account.subject.name).includes(needle)) &&
        (!types.length || types.includes(account.subject.type)) &&
        (!tiers.length || tiers.includes(account.tier)),
    )
    .sort(compare);
});
const total = computed(() => accounts.data.value?.length ?? 0);
const taken = computed(() => (accounts.data.value ?? []).map((account) => account.subjectAssetId));

const columns = computed<TableColumn[]>(() => [
  { key: "subject", label: t("reputation.columns.subject"), width: "30%" },
  { key: "standing", label: t("reputation.columns.standing"), width: "24%" },
  { key: "trend", label: t("reputation.columns.trend"), class: "hidden xl:table-cell" },
  { key: "last", label: t("reputation.columns.last") },
]);

const params = computed(() => ({ campaign: segment.value ?? "" }));
const accountRoute = (account: { id: string }) => ({
  name: "campaign-reputation-account",
  params: { ...params.value, account: toRefSegment(account.id) },
  query: route.query,
});
const accountRouteOf = (accountId: string) => accountRoute({ id: accountId });

const breadcrumb = computed(() => [
  { label: campaign.value?.name ?? "", to: campaign.value ? campaignHomePath(campaign.value) : "/dashboard" },
  { label: t("reputation.title") },
]);

const creating = ref(false);
function created(account: ReputationAccountItem): void {
  void router.push(accountRoute(account));
}
const openAccountId = computed(() =>
  typeof route.params.account === "string" ? parseRefSegment(route.params.account)?.id : undefined,
);
</script>

<template>
  <ListPageHeader
    :title="t('reputation.title')"
    icon="ui-scale"
    :subtitle="t('reputation.subtitle')"
    :breadcrumb="breadcrumb"
    :create-label="writable && !disabled ? t('reputation.create.action') : undefined"
    @create="creating = true"
  />
  <CampaignReadOnlyNote class="mb-4" />

  <EmptyState
    v-if="disabled"
    icon="ui-scale"
    :title="t('reputation.disabled.title')"
    :text="t('reputation.disabled.text')"
  >
    <template
      v-if="can('campaignSettings.update')"
      #action
    >
      <BaseButton
        variant="primary"
        icon="nav-einstellungen"
        :to="{ name: 'campaign-settings-reputation', params }"
      >
        {{ t("reputation.disabled.toSettings") }}
      </BaseButton>
    </template>
  </EmptyState>
  <InfoNote
    v-else-if="accounts.isError.value"
    tone="danger"
  >
    {{ errorText(accounts.error.value) }}
  </InfoNote>
  <template v-else>
    <SectionCard
      v-if="recent.data.value?.length"
      :title="t('reputation.recent.title')"
      icon="ui-scale"
      class="mb-4"
    >
      <ul class="flex flex-col divide-y divide-line">
        <li
          v-for="entry in recent.data.value"
          :key="entry.id"
          class="flex flex-wrap items-baseline gap-x-3 gap-y-0.5 py-1.5"
        >
          <span class="w-24 shrink-0 font-semibold tabular-nums text-ink">{{ pointsText(entry.delta) }}</span>
          <RouterLink
            :to="accountRouteOf(entry.accountId)"
            class="name-link hover:underline"
          >
            {{ entry.subject.name }}
          </RouterLink>
          <span class="min-w-0 flex-1 truncate text-ink-2">{{ noteOf(entry) }}</span>
          <time
            class="text-[0.875rem] text-ink-2"
            :datetime="entry.createdAt"
            :title="format.date(entry.createdAt, 'dateTime')"
          >{{ format.relative(entry.createdAt) }}</time>
        </li>
      </ul>
    </SectionCard>

    <ListToolbar
      v-model:query="term"
      v-model:active="active"
      v-model:sort="sort"
      :placeholder="t('reputation.search.placeholder')"
      :filters="filters"
      :sort-options="sortOptions"
    />
    <ResultBar
      v-if="!accounts.isPending.value && total > 0"
      v-model:sort="sort"
      :views="false"
      :sort-options="sortOptions"
      :text="filtered ? t('reputation.shown', { count: rows.length, total }) : t('reputation.count', total, { count: total })"
    />
    <DataTable
      :columns="columns"
      :rows="rows"
      :row-to="accountRoute"
      :caption="t('reputation.caption')"
      :loading="accounts.isPending.value"
    >
      <template #cell-subject="{ row }">
        <div class="flex min-w-0 items-center gap-2">
          <Icon
            :name="SUBJECT_ICONS[row.subject.type]"
            :size="20"
            class="shrink-0 text-ink-2"
          />
          <div class="min-w-0">
            <RouterLink
              :to="accountRoute(row)"
              class="name-link text-[1.0625rem] hover:underline"
              :class="row.subject.status === 'ARCHIVED' ? 'line-through' : ''"
            >
              {{ row.subject.name }}
            </RouterLink>
            <p class="text-[0.875rem] text-ink-2">
              {{ t(`reputation.subjectTypes.${row.subject.type}`) }}
            </p>
          </div>
        </div>
      </template>
      <template #cell-standing="{ row }">
        <ReputationMeter
          :points="row.points"
          :tier="row.tier"
        />
      </template>
      <template #cell-trend="{ row }">
        <ReputationTrend :values="row.trend" />
      </template>
      <template #cell-last="{ row }">
        <div
          v-if="row.lastEntry"
          class="min-w-0"
        >
          <p class="text-ink">
            <span class="font-semibold tabular-nums">{{ pointsText(row.lastEntry.delta) }}</span>
            <span
              v-if="noteOf(row.lastEntry)"
              class="text-ink-2"
            > · {{ noteOf(row.lastEntry) }}</span>
          </p>
          <time
            class="text-[0.875rem] text-ink-2"
            :datetime="row.lastEntry.createdAt"
            :title="format.date(row.lastEntry.createdAt, 'dateTime')"
          >{{ format.relative(row.lastEntry.createdAt) }}</time>
        </div>
        <span
          v-else
          class="text-ink-2"
        >{{ t("reputation.noChanges") }}</span>
      </template>
      <template #mobile="{ row }">
        <div class="flex flex-col gap-2">
          <div class="flex items-center gap-2">
            <Icon
              :name="SUBJECT_ICONS[row.subject.type]"
              :size="20"
              class="shrink-0 text-ink-2"
            />
            <p class="name-link text-[1.125rem] leading-tight">
              {{ row.subject.name }}
            </p>
          </div>
          <ReputationMeter
            :points="row.points"
            :tier="row.tier"
          />
          <p
            v-if="row.lastEntry && noteOf(row.lastEntry)"
            class="line-clamp-2 text-[0.9375rem] text-ink-2"
          >
            {{ pointsText(row.lastEntry.delta) }} · {{ noteOf(row.lastEntry) }}
          </p>
        </div>
      </template>
      <template #empty>
        <EmptyState
          v-if="filtered"
          compact
          icon="aktion-suchen"
          :text="t('reputation.emptyFilter')"
        />
        <EmptyState
          v-else
          icon="ui-scale"
          :text="t('reputation.empty')"
        >
          <template
            v-if="writable"
            #action
          >
            <BaseButton
              variant="primary"
              icon="aktion-hinzufuegen"
              @click="creating = true"
            >
              {{ t("reputation.create.action") }}
            </BaseButton>
          </template>
        </EmptyState>
      </template>
    </DataTable>
  </template>

  <CreateReputationAccountDialog
    v-if="campaignId"
    v-model="creating"
    :campaign-id="campaignId"
    :taken="taken"
    @created="created"
  />
  <RouterView
    v-if="openAccountId"
    :key="$route.fullPath"
  />
</template>
