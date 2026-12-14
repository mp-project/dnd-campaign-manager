<script setup lang="ts">
/**
 * "Neu entdeckt" on the player view's overview: what the game master revealed to the signed-in
 * player, newest first, each with its kind and since when; a name opens the content like a
 * mention would (dialog or its page). Above them how many of each kind there are, each leading to
 * that kind's tab of the discoveries page. Game master and editors looking at the player view get
 * "Zuletzt freigegeben" instead: the campaign's shares, newest first.
 */
import { computed } from "vue";
import { useRoute } from "vue-router";

import BaseButton from "@/components/base/BaseButton.vue";
import Icon from "@/components/base/Icon.vue";
import SkeletonSwitch from "@/components/base/SkeletonSwitch.vue";
import ListSkeleton from "@/components/data/ListSkeleton.vue";
import InfoNote from "@/components/page/InfoNote.vue";
import SectionCard from "@/components/page/SectionCard.vue";
import { errorMessageKey } from "@/core/api/errors";
import { useContentOpener } from "@/core/content/contentOpener";
import { useAppI18n } from "@/core/i18n";
import { useFormat } from "@/core/i18n/format";

import { DISCOVERY_KINDS, useDiscoveries } from "../discoveries";

const props = defineProps<{ campaignId: string }>();

/** At most this many; the discoveries page lists the rest. */
const SHOWN = 6;

const { t } = useAppI18n();
const { relative } = useFormat();
const opener = useContentOpener();
const route = useRoute();
const { player, discoveries, pending, failure: failed } = useDiscoveries(() => props.campaignId);
const allRoute = computed(() => ({ name: "player-discoveries", params: { campaign: route.params.campaign as string } }));

// i18n-dynamic: content-shares.discoveries.kind.*
/** The kinds found so far with their number, in the page's order. */
const counts = computed(() =>
  DISCOVERY_KINDS.map((entry) => {
    const kind = opener.kindOf({ assetType: entry.assetType });
    return {
      slug: entry.slug,
      icon: kind?.icon ?? ("nav-entdeckungen" as const),
      label: kind ? t(kind.label) : entry.slug,
      count: discoveries.value.filter((share) => share.asset.assetType === entry.assetType).length,
    };
  }).filter((entry) => entry.count > 0),
);
const kindOfRoute = (slug: string) => ({ ...allRoute.value, query: { art: slug } });
/** The kind in the singular ("Quest", not "Quests"); kinds the page doesn't filter by keep their list name. */
const kindLabel = (assetType: string, fallback: string | undefined) => {
  const known = DISCOVERY_KINDS.find((entry) => entry.assetType === assetType);
  return known ? t(`content-shares.discoveries.kind.${known.assetType}`) : fallback;
};

const rows = computed(() =>
  discoveries.value.slice(0, SHOWN).map((share) => {
    const asset = { id: share.asset.id, assetType: share.asset.assetType };
    const kind = opener.kindOf(asset);
    return {
      id: share.id,
      asset,
      title: share.asset.title,
      icon: kind?.icon ?? ("nav-entdeckungen" as const),
      kindLabel: kindLabel(asset.assetType, kind ? t(kind.label) : undefined),
      at: share.at,
      opens: opener.canOpen(asset),
    };
  }),
);
</script>

<template>
  <SectionCard
    :title="player ? t('content-shares.recent.title') : t('content-shares.recent.titleGameMaster')"
    icon="nav-entdeckungen"
  >
    <template #header-actions>
      <BaseButton
        variant="ghost"
        size="sm"
        :to="allRoute"
      >
        {{ t("content-shares.recent.all") }}
      </BaseButton>
    </template>
    <SkeletonSwitch
      v-if="pending"
      loading
    >
      <template #skeleton>
        <ListSkeleton
          :rows="3"
          no-chip
        />
      </template>
    </SkeletonSwitch>
    <InfoNote
      v-else-if="failed"
      tone="danger"
    >
      {{ t(errorMessageKey(failed)) }}
    </InfoNote>
    <p
      v-else-if="!rows.length"
      class="text-ink-2"
    >
      {{ player ? t("content-shares.recent.empty") : t("content-shares.recent.emptyGameMaster") }}
    </p>
    <template v-else>
      <ul
        class="mb-4 grid grid-cols-2 gap-2"
        :aria-label="t('content-shares.recent.counts')"
      >
        <li
          v-for="entry in counts"
          :key="entry.slug"
        >
          <RouterLink
            :to="kindOfRoute(entry.slug)"
            class="flex items-center gap-1.5 rounded-control border border-line bg-parchment px-2.5 py-2 hover:border-gold focus-visible:outline-2 focus-visible:outline-gold md:gap-2 md:px-3"
          >
            <Icon
              :name="entry.icon"
              :size="20"
              class="shrink-0 text-earth"
            />
            <span class="min-w-0 flex-1 truncate text-[0.875rem] md:text-[0.9375rem]">{{ entry.label }}</span>
            <b class="num text-brand">{{ entry.count }}</b>
          </RouterLink>
        </li>
      </ul>
      <ul class="flex flex-col divide-y divide-line">
        <li
          v-for="row in rows"
          :key="row.id"
          class="flex items-center gap-3 py-2 first:pt-0 last:pb-0"
        >
          <Icon
            :name="row.icon"
            :size="20"
            class="shrink-0 text-gold"
          />
          <span class="min-w-0 flex-1">
            <button
              v-if="row.opens"
              type="button"
              class="name-link block max-w-full truncate text-left"
              @click="opener.open(row.asset)"
            >
              {{ row.title }}
            </button>
            <span
              v-else
              class="block truncate font-semibold text-heading"
            >{{ row.title }}</span>
            <span
              v-if="row.kindLabel"
              class="meta block truncate"
            >{{ row.kindLabel }}</span>
          </span>
          <time
            class="meta num shrink-0"
            :datetime="row.at"
          >{{ relative(row.at) }}</time>
        </li>
      </ul>
    </template>
  </SectionCard>
</template>
