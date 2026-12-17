<script setup lang="ts">
/**
 * Marktplatz (`/marktplatz`): packages others made, approved by the reviewers. A search over title,
 * summary and tags, filters by kind, language and edition, ordered by adoptions, last update or
 * name; more come page by page. A package opens its page as a dialog (`/marktplatz/:package`),
 * which adopts it; „Paket veröffentlichen“ opens publishing over the own packages.
 */
import { useInfiniteQuery } from "@tanstack/vue-query";
import { computed, ref } from "vue";
import { useRoute, useRouter } from "vue-router";

import BaseButton from "@/components/base/BaseButton.vue";
import GridCardSkeleton from "@/components/data/GridCardSkeleton.vue";
import SkeletonSwitch from "@/components/base/SkeletonSwitch.vue";
import EmptyState from "@/components/page/EmptyState.vue";
import InfoNote from "@/components/page/InfoNote.vue";
import ListToolbar from "@/components/page/ListToolbar.vue";
import PageHeader from "@/components/page/PageHeader.vue";
import ResultBar from "@/components/page/ResultBar.vue";
import { errorMessageKey } from "@/core/api/errors";
import { useAppI18n } from "@/core/i18n";
import { useSettledTerm } from "@/core/search/settledTerm";

import type { MarketplaceFilter, MarketplaceSort, PackageKind, PackageLanguage } from "../api";
import MarketplaceTabs from "../components/MarketplaceTabs.vue";
import PackageCard from "../components/PackageCard.vue";
import { MARKETPLACE_SORTS, PACKAGE_EDITIONS, PACKAGE_KINDS, PACKAGE_LANGUAGES } from "../model";
import { marketplacePackagesQuery } from "../queries";

// i18n-dynamic: marketplace.kinds.*, marketplace.languages.*, marketplace.sorts.*
const { t } = useAppI18n();
const route = useRoute();
const router = useRouter();

const term = ref(typeof route.query.q === "string" ? route.query.q : "");
const search = useSettledTerm(term);
const active = ref<Record<string, string[]>>({});
const sort = ref<MarketplaceSort>("popular");

const filters = computed(() => [
  {
    key: "kind",
    label: t("marketplace.filter.kind"),
    options: PACKAGE_KINDS.map(({ kind }) => ({ value: kind, label: t(`marketplace.kinds.${kind}`) })),
  },
  {
    key: "language",
    label: t("marketplace.filter.language"),
    options: PACKAGE_LANGUAGES.map((language) => ({ value: language, label: t(`marketplace.languages.${language}`) })),
  },
  {
    key: "edition",
    label: t("marketplace.filter.edition"),
    options: PACKAGE_EDITIONS.map((year) => ({ value: String(year), label: t("marketplace.edition", { year }) })),
  },
  {
    key: "origin",
    label: t("marketplace.filter.origin"),
    options: [{ value: "official", label: t("marketplace.filter.onlyOfficial") }],
  },
]);
const sortOptions = computed(() => MARKETPLACE_SORTS.map((value) => ({ value, label: t(`marketplace.sorts.${value}`) })));

const filter = computed<MarketplaceFilter>(() => {
  const kind = (active.value.kind ?? []) as PackageKind[];
  const language = (active.value.language ?? []) as PackageLanguage[];
  const editionYear = (active.value.edition ?? []).map(Number);

  return {
    sort: sort.value,
    ...(search.value ? { q: search.value } : {}),
    ...(kind.length ? { kind } : {}),
    ...(language.length ? { language } : {}),
    ...(editionYear.length ? { editionYear } : {}),
    ...(active.value.origin?.includes("official") ? { official: true } : {}),
  };
});
const filtered = computed(() => !!search.value || Object.values(active.value).some((values) => values.length > 0));

const packages = useInfiniteQuery(computed(() => marketplacePackagesQuery(filter.value)));
const entries = computed(() => packages.data.value?.pages.flatMap((page) => page.data) ?? []);

function resetFilters(): void {
  term.value = "";
  active.value = {};
  void router.replace({ query: {} });
}
</script>

<template>
  <PageHeader
    :title="t('marketplace.title')"
    icon="nav-marketplace"
    :subtitle="t('marketplace.subtitle')"
    :breadcrumb="[{ label: t('marketplace.breadcrumb.account'), to: '/dashboard' }, { label: t('marketplace.title') }]"
  >
    <template #actions>
      <BaseButton
        variant="primary"
        icon="nav-marketplace"
        :to="{ name: 'marketplace-publish' }"
        data-track="marketplace.publish.open"
      >
        {{ t("marketplace.publish.open") }}
      </BaseButton>
    </template>
  </PageHeader>
  <MarketplaceTabs />

  <ListToolbar
    v-model:query="term"
    v-model:active="active"
    v-model:sort="sort"
    :placeholder="t('marketplace.search.placeholder')"
    :filters="filters"
    :sort-options="sortOptions"
  />
  <SkeletonSwitch :loading="packages.isPending.value">
    <template #skeleton>
      <div class="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        <GridCardSkeleton
          v-for="index in 6"
          :key="index"
          :badges="3"
        />
      </div>
    </template>
    <InfoNote
      v-if="packages.isError.value"
      tone="danger"
    >
      {{ t(errorMessageKey(packages.error.value)) }}
    </InfoNote>
    <template v-else>
      <ResultBar
        v-model:sort="sort"
        :text="t('marketplace.count', entries.length, { count: entries.length })"
        :sort-options="sortOptions"
      />
      <ul
        v-if="entries.length"
        class="grid gap-4 sm:grid-cols-2 xl:grid-cols-3"
      >
        <li
          v-for="entry in entries"
          :key="entry.id"
        >
          <PackageCard :entry="entry" />
        </li>
      </ul>
      <EmptyState
        v-else-if="filtered"
        compact
        icon="aktion-suchen"
        :text="t('marketplace.emptyFilter')"
      >
        <template #action>
          <BaseButton @click="resetFilters">
            {{ t("marketplace.resetFilters") }}
          </BaseButton>
        </template>
      </EmptyState>
      <EmptyState
        v-else
        icon="nav-marketplace"
        :text="t('marketplace.empty')"
      />
      <div
        v-if="packages.hasNextPage.value"
        class="mt-4 flex justify-center"
      >
        <BaseButton
          :loading="packages.isFetchingNextPage.value"
          data-track="marketplace.loadMore"
          @click="packages.fetchNextPage()"
        >
          {{ t("marketplace.loadMore") }}
        </BaseButton>
      </div>
    </template>
  </SkeletonSwitch>

  <RouterView :key="$route.fullPath" />
</template>
