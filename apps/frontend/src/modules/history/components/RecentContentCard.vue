<script setup lang="ts">
/**
 * The dashboard's "Zuletzt bearbeitet": content the account changed lately in its campaigns and
 * still reads, newest first, with the kind's sign, the campaign and when. Each opens through its
 * kind's route in the area the account has in that campaign (game master's or player's view).
 */
import { toRefSegment } from "@dnd/contracts";
import { useQuery } from "@tanstack/vue-query";
import { computed } from "vue";
import type { RouteLocationRaw } from "vue-router";

import Icon from "@/components/base/Icon.vue";
import Skeleton from "@/components/base/Skeleton.vue";
import SkeletonSwitch from "@/components/base/SkeletonSwitch.vue";
import SectionCard from "@/components/page/SectionCard.vue";
import { useMyCampaigns } from "@/core/campaign/campaign";
import { useAppI18n } from "@/core/i18n";
import { useFormat } from "@/core/i18n/format";
import { kindOfHit, useSearchContentKinds } from "@/core/search/entries";

import type { RecentContent } from "../api";
import { myRecentContentQuery } from "../queries";

const SHOWN = 5;

const { t } = useAppI18n();
const format = useFormat();
const kinds = useSearchContentKinds();
const campaigns = useMyCampaigns();
const recent = useQuery(myRecentContentQuery);

const roles = computed(() => new Map((campaigns.data.value?.data ?? []).map((campaign) => [campaign.id, campaign.role])));
const shown = computed(() => (recent.data.value ?? []).slice(0, SHOWN));

function routeOf(entry: RecentContent): RouteLocationRaw | null {
  const area = roles.value.get(entry.campaign.id) === "PLAYER" ? "player" : "campaign";
  const name = kindOfHit(kinds, entry)?.routes[area];
  return name
    ? { name, params: { campaign: toRefSegment(entry.campaign.id, entry.campaign.slug), asset: toRefSegment(entry.assetId) } }
    : null;
}
</script>

<template>
  <SectionCard
    :title="t('history.dashboard.title')"
    icon="ui-clock"
  >
    <SkeletonSwitch :loading="recent.isPending.value">
      <template #skeleton>
        <Skeleton
          shape="text"
          :lines="4"
        />
      </template>
      <p
        v-if="shown.length === 0"
        class="text-ink-2"
      >
        {{ t("history.dashboard.none") }}
      </p>
      <ul
        v-else
        class="flex flex-col gap-3"
      >
        <li
          v-for="entry in shown"
          :key="entry.assetId"
          class="flex items-start gap-2.5"
        >
          <Icon
            :name="kindOfHit(kinds, entry)?.icon ?? 'ui-file'"
            :size="20"
            class="mt-0.5 shrink-0 text-earth"
          />
          <div class="min-w-0 flex-1">
            <RouterLink
              v-if="routeOf(entry)"
              :to="routeOf(entry)!"
              class="name-link block truncate hover:underline"
            >
              {{ entry.name }}
            </RouterLink>
            <span
              v-else
              class="block truncate font-semibold text-heading"
            >{{ entry.name }}</span>
            <p class="meta truncate">
              {{ entry.campaign.name }} · {{ format.relative(entry.changedAt) }}
            </p>
          </div>
        </li>
      </ul>
    </SkeletonSwitch>
  </SectionCard>
</template>
