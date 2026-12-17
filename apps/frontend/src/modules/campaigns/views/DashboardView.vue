<script setup lang="ts">
/**
 * Start page after signing in: a greeting with what comes next (the next session, waiting
 * invitations), then the account's campaigns, split into those it leads (game master) and those it
 * joined, with search and a filter; "Kampagne erstellen" for accounts allowed to. Owned campaigns
 * open the game master's area, joined ones as player the player view. The side column holds the
 * next sessions across campaigns (`UpcomingSessionsCard`), what the account changed lately
 * (`RecentContentCard`), library and marketplace (`LibraryShortcutCard`) and, only while any wait,
 * the pending invitations (`MyInvitationsCard`; below `lg` first, and the welcome text points to
 * them); archived campaigns at the end to restore them (`ArchivedCampaignsCard`). Cards (as in the
 * clickdummy, with the campaign's picture and its next and last session; one, two or three side by
 * side by the column's width) or a list (`CampaignTable`); the choice is remembered in this
 * browser. „Aus Export importieren“ builds a new campaign from an export (`ImportCampaignDialog`);
 * such imports show above the campaigns until built (`CampaignImportsCard`), the campaign meanwhile
 * as „Wird importiert“.
 */
import { keepPreviousData, useQuery } from "@tanstack/vue-query";
import { computed, ref, watch } from "vue";
import { useRoute, useRouter } from "vue-router";

import BaseButton from "@/components/base/BaseButton.vue";
import Icon from "@/components/base/Icon.vue";
import SelectInput from "@/components/base/SelectInput.vue";
import SkeletonSwitch from "@/components/base/SkeletonSwitch.vue";
import TextInput from "@/components/base/TextInput.vue";
import type { Option } from "@/components/base/types";
import InfoNote from "@/components/page/InfoNote.vue";
import ResultBar from "@/components/page/ResultBar.vue";
import PageHeader from "@/components/page/PageHeader.vue";
import EmptyState from "@/components/page/EmptyState.vue";
import { cachePolicy } from "@/core/api/cachePolicy";
import { errorMessageKey } from "@/core/api/errors";
import { meKey } from "@/core/api/queryClient";
import { type Campaign, useMyCampaigns } from "@/core/campaign/campaign";
import { useAppI18n } from "@/core/i18n";
import { useFormat } from "@/core/i18n/format";
import { useMe } from "@/core/auth/session";
import { useCan } from "@/core/permissions/useCan";
import { logger } from "@/core/log";
import { useSettledTerm } from "@/core/search/settledTerm";
import MyInvitationsCard from "@/modules/campaign-invitations/components/MyInvitationsCard.vue";
import RecentContentCard from "@/modules/history/components/RecentContentCard.vue";
import LibraryShortcutCard from "@/modules/marketplace/components/LibraryShortcutCard.vue";
import { myCampaignPicturesQuery } from "@/modules/media/queries";
import UpcomingSessionsCard from "@/modules/sessions/components/UpcomingSessionsCard.vue";
import { mySessionsQuery } from "@/modules/sessions/queries";
import CampaignImportsCard from "@/modules/import-export/components/CampaignImportsCard.vue";
import ImportCampaignDialog from "@/modules/import-export/components/ImportCampaignDialog.vue";

import ArchivedCampaignsCard from "../components/ArchivedCampaignsCard.vue";
import CampaignCardSkeleton from "../components/CampaignCardSkeleton.vue";
import CampaignCard from "../components/CampaignCard.vue";
import CampaignTable from "../components/CampaignTable.vue";
import { searchMyCampaigns } from "../api";
import CreateCampaignDialog from "../components/CreateCampaignDialog.vue";
import { rulesetsQuery } from "../queries";

type Filter = "all" | "owned" | "joined";

const { t } = useAppI18n();
const { canGlobally } = useCan();
const campaigns = useMyCampaigns();
const rulesets = useQuery(rulesetsQuery);
const pictures = useQuery(myCampaignPicturesQuery);
const sessions = useQuery(mySessionsQuery);
const format = useFormat();
const me = useMe();

const query = ref("");
const filter = ref<Filter>("all");
const createOpen = ref(false);
/** Pending invitations (reported by `MyInvitationsCard`): they come first on narrow screens. */
const pendingInvitations = ref(0);
const canCreate = computed(() => canGlobally("campaigns.create"));
const canMarketplace = computed(() => canGlobally("marketplace.publish") || canGlobally("marketplace.adopt"));
const dates = computed(() => new Map((sessions.data.value?.campaigns ?? []).map((entry) => [entry.campaignId, entry])));

/** "Willkommen zurück, Lea" once the profile is there. */
const greeting = computed(() => {
  const name = me.data.value?.displayName;
  return name ? t("campaigns.dashboard.greeting", { name }) : t("campaigns.dashboard.title");
});
/** What comes next in one line: the next session, waiting invitations; the general text without either. */
const summary = computed(() => {
  const next = sessions.data.value?.upcoming[0];
  const parts = [
    ...(next
      ? [t("campaigns.dashboard.summaryNext", { name: next.name, campaign: next.campaign.name, date: format.date(next.startsAt, "dayLong") })]
      : []),
    ...(pendingInvitations.value > 0
      ? [t("campaigns.dashboard.summaryInvitations", pendingInvitations.value, { count: pendingInvitations.value })]
      : []),
  ];
  return parts.length ? parts.join(" ") : t("campaigns.dashboard.subtitle");
});
const canImport = computed(() => canCreate.value && canGlobally("importExport.importCampaign"));
/** „Aus Export importieren“: open, and the import it goes on with (null: a new file). */
const importOpen = ref(false);
const importId = ref<string | null>(null);

function openImport(id: string | null = null): void {
  importId.value = id;
  importOpen.value = true;
}

// `?neu=1` (the action "Kampagne erstellen" of the general search) opens the dialog once, decided
// when the profile (and with it the right to create) has loaded.
const route = useRoute();
const router = useRouter();
watch(
  [() => route.query.neu, () => me.data.value],
  ([neu, profile]) => {
    if (neu !== "1" || !profile) return;
    if (canCreate.value) createOpen.value = true;
    void router.replace({ query: { ...route.query, neu: undefined } });
  },
  { immediate: true },
);

const filterOptions = computed<Option<Filter>[]>(() => [
  { value: "all", label: t("campaigns.dashboard.filterAll") },
  { value: "owned", label: t("campaigns.dashboard.filterOwned") },
  { value: "joined", label: t("campaigns.dashboard.filterJoined") },
]);

const rulesetNames = computed(() => new Map((rulesets.data.value?.data ?? []).map((ruleset) => [ruleset.id, ruleset.name])));
const all = computed<Campaign[]>(() => campaigns.data.value?.data ?? []);
const isOwned = (campaign: Campaign) => campaign.role === "OWNER";

// With a search the server answers: names, members and the game master count, and each campaign
// says why it fits (accents and case don't matter).
const settled = useSettledTerm(query);
const searched = useQuery(
  computed(() => ({
    queryKey: meKey("campaigns", "search", settled.value),
    queryFn: () => searchMyCampaigns(settled.value),
    enabled: settled.value.length > 0,
    ...cachePolicy("list"),
    placeholderData: keepPreviousData,
  })),
);
/** The server's answer to the current search is still out (the last hits stay meanwhile). */
const searching = computed(() => !!query.value.trim() && (settled.value !== query.value.trim() || searched.isFetching.value));
const matchOf = computed(
  () => new Map((searched.data.value?.data ?? []).map((campaign) => [campaign.id, campaign.searchMatch])),
);
const filtered = computed(() => {
  const source: Campaign[] = settled.value ? (searched.data.value?.data ?? []) : all.value;
  return source.filter((campaign) => filter.value === "all" || (filter.value === "owned") === isOwned(campaign));
});
const owned = computed(() => filtered.value.filter(isOwned));
const joined = computed(() => filtered.value.filter((campaign) => !isOwned(campaign)));

// Cards or list, remembered in this browser.
const VIEW_KEY = "questaria.dashboard.view";
function storedView(): "grid" | "list" {
  try {
    return localStorage.getItem(VIEW_KEY) === "list" ? "list" : "grid";
  } catch (error) {
    // Without storage the cards show, as for a first visit.
    logger.warn("Dashboard view could not be read", { error });
    return "grid";
  }
}
const view = ref<"grid" | "list">(storedView());
watch(view, (value) => {
  try {
    localStorage.setItem(VIEW_KEY, value);
  } catch (error) {
    // The choice then lasts for this page only.
    logger.warn("Dashboard view could not be stored", { error });
  }
});

function reset(): void {
  query.value = "";
  filter.value = "all";
}
</script>

<template>
  <PageHeader
    :title="greeting"
    icon="nav-dashboard"
    :subtitle="summary"
    :mobile-subtitle="summary"
    :breadcrumb="[{ label: t('campaigns.dashboard.breadcrumb') }, { label: t('campaigns.dashboard.title') }]"
  >
    <template
      v-if="canCreate"
      #actions
    >
      <BaseButton
        v-if="canImport"
        icon="aktion-import"
        data-track="campaigns.dashboard.importCampaign"
        @click="openImport()"
      >
        {{ t("import-export.campaignImport.action") }}
      </BaseButton>
      <BaseButton
        variant="primary"
        icon="aktion-hinzufuegen"
        @click="createOpen = true"
      >
        {{ t("campaigns.create.action") }}
      </BaseButton>
    </template>
    <template
      v-if="canCreate"
      #mobile-actions
    >
      <BaseButton
        v-if="canImport"
        icon="aktion-import"
        icon-only
        :label="t('import-export.campaignImport.action')"
        @click="openImport()"
      />
      <BaseButton
        variant="primary"
        icon="aktion-hinzufuegen"
        icon-only
        :label="t('campaigns.create.action')"
        @click="createOpen = true"
      />
    </template>
  </PageHeader>

  <div class="grid gap-6 lg:grid-cols-[minmax(0,1fr)_21.25rem]">
    <div class="min-w-0">
      <CampaignImportsCard @resume="openImport" />
      <SkeletonSwitch :loading="campaigns.isPending.value">
        <template #skeleton>
          <CampaignCardSkeleton />
        </template>
        <div
          v-if="campaigns.isError.value"
          class="flex flex-col items-start gap-3"
        >
          <InfoNote
            tone="danger"
            announce
          >
            {{ t("campaigns.dashboard.error") }} {{ t(errorMessageKey(campaigns.error.value)) }}
          </InfoNote>
          <BaseButton
            size="sm"
            icon="ui-refresh"
            @click="campaigns.refetch()"
          >
            {{ t("common.actions.retry") }}
          </BaseButton>
        </div>

        <EmptyState
          v-else-if="all.length === 0"
          icon="nav-kampagne"
          :title="t('campaigns.dashboard.welcomeTitle')"
          :text="t('campaigns.dashboard.welcomeText')"
        >
          <p
            v-if="pendingInvitations > 0"
            class="font-semibold text-heading"
          >
            {{ t("campaigns.dashboard.pendingInvitations", pendingInvitations, { count: pendingInvitations }) }}
          </p>
          <template
            v-if="canCreate"
            #action
          >
            <div class="flex flex-wrap justify-center gap-2">
              <BaseButton
                v-if="canImport"
                icon="aktion-import"
                @click="openImport()"
              >
                {{ t("import-export.campaignImport.action") }}
              </BaseButton>
              <BaseButton
                variant="primary"
                icon="aktion-hinzufuegen"
                @click="createOpen = true"
              >
                {{ t("campaigns.create.action") }}
              </BaseButton>
            </div>
          </template>
        </EmptyState>

        <template v-else>
          <div class="mb-5 flex flex-wrap items-center gap-3">
            <div class="min-w-0 flex-1 md:max-w-xl">
              <label
                for="dashboard-search"
                class="sr-only"
              >{{ t("campaigns.dashboard.search") }}</label>
              <TextInput
                id="dashboard-search"
                v-model="query"
                type="search"
                icon="aktion-suchen"
                :placeholder="t('campaigns.dashboard.searchLabel')"
              />
            </div>
            <div class="w-full sm:w-52">
              <label
                for="dashboard-filter"
                class="sr-only"
              >{{ t("campaigns.dashboard.filter") }}</label>
              <SelectInput
                id="dashboard-filter"
                v-model="filter"
                :options="filterOptions"
              />
            </div>
          </div>

          <ResultBar
            v-model:view="view"
            :text="t('campaigns.dashboard.count', filtered.length, { count: filtered.length })"
            views
          />

          <section
            v-if="owned.length > 0"
            class="mb-7 @container"
            aria-labelledby="dashboard-owned"
          >
            <h2
              id="dashboard-owned"
              class="section-title mb-3 flex items-center gap-3"
            >
              <Icon
                name="orig-krone"
                :size="24"
                class="text-gold"
              /><span>{{ t("campaigns.dashboard.owned") }} <span class="num font-normal text-ink-2">({{ owned.length }})</span></span>
            </h2>
            <CampaignTable
              v-if="view === 'list'"
              :campaigns="owned"
              :ruleset-names="rulesetNames"
              :matches="matchOf"
              :caption="t('campaigns.dashboard.owned')"
            />
            <ul
              v-else
              class="grid gap-3 @xl:grid-cols-2 @xl:gap-4 @3xl:grid-cols-3"
            >
              <li
                v-for="campaign in owned"
                :key="campaign.id"
              >
                <CampaignCard
                  :campaign="campaign"
                  :ruleset-name="rulesetNames.get(campaign.rulesetId)"
                  :match="matchOf.get(campaign.id)"
                  :picture="pictures.data.value?.links.get(campaign.id)"
                  :dates="dates.get(campaign.id)"
                />
              </li>
            </ul>
          </section>

          <section
            v-if="joined.length > 0"
            class="mb-7 @container"
            aria-labelledby="dashboard-joined"
          >
            <h2
              id="dashboard-joined"
              class="section-title mb-3 flex items-center gap-3"
            >
              <Icon
                name="ui-users"
                :size="24"
                class="text-gold"
              /><span>{{ t("campaigns.dashboard.joined") }} <span class="num font-normal text-ink-2">({{ joined.length }})</span></span>
            </h2>
            <CampaignTable
              v-if="view === 'list'"
              :campaigns="joined"
              :ruleset-names="rulesetNames"
              :matches="matchOf"
              :caption="t('campaigns.dashboard.joined')"
              show-role
            />
            <ul
              v-else
              class="grid gap-3 @xl:grid-cols-2 @xl:gap-4 @3xl:grid-cols-3"
            >
              <li
                v-for="campaign in joined"
                :key="campaign.id"
              >
                <CampaignCard
                  :campaign="campaign"
                  :ruleset-name="rulesetNames.get(campaign.rulesetId)"
                  :match="matchOf.get(campaign.id)"
                  :picture="pictures.data.value?.links.get(campaign.id)"
                  :dates="dates.get(campaign.id)"
                  show-role
                />
              </li>
            </ul>
          </section>

          <InfoNote
            v-if="settled && searched.isError.value"
            tone="danger"
            announce
          >
            {{ t(errorMessageKey(searched.error.value)) }}
          </InfoNote>
          <div
            v-else-if="searching && filtered.length === 0"
            aria-busy="true"
          >
            <span
              class="sr-only"
              role="status"
            >{{ t("common.states.loading") }}</span>
            <CampaignCardSkeleton :count="2" />
          </div>
          <EmptyState
            v-else-if="filtered.length === 0"
            compact
            icon="nav-kampagne"
            :text="t('campaigns.dashboard.noMatch')"
          >
            <template #action>
              <BaseButton @click="reset">
                {{ t("campaigns.dashboard.resetSearch") }}
              </BaseButton>
            </template>
          </EmptyState>
        </template>
      </SkeletonSwitch>

      <ArchivedCampaignsCard class="mt-7" />
    </div>
    <aside
      class="flex min-w-0 flex-col gap-5 lg:order-none"
      :class="pendingInvitations > 0 && 'order-first'"
    >
      <MyInvitationsCard
        v-show="pendingInvitations > 0"
        @count="pendingInvitations = $event"
      />
      <template v-if="all.length > 0">
        <UpcomingSessionsCard />
        <RecentContentCard />
      </template>
      <LibraryShortcutCard v-if="canMarketplace" />
    </aside>
  </div>

  <ImportCampaignDialog
    v-if="canImport"
    v-model="importOpen"
    :resume-id="importId"
  />
  <CreateCampaignDialog
    v-if="canCreate"
    v-model="createOpen"
  />
</template>
