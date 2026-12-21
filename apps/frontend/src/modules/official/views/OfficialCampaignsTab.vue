<script setup lang="ts">
/**
 * Tab „Kampagnen“ (`/offiziell/kampagnen`): the official campaigns, adventures every administrator
 * keeps (owned by the system account, no players) and publishes as official campaign packages. Each
 * opens in the campaign area or goes to the publish drawer as a whole campaign; „Kampagne anlegen“
 * is the drawer `…/neu` over this tab.
 */
import { toRefSegment } from "@dnd/contracts";
import { useQuery } from "@tanstack/vue-query";
import { computed } from "vue";

import Badge from "@/components/base/Badge.vue";
import BaseButton from "@/components/base/BaseButton.vue";
import Skeleton from "@/components/base/Skeleton.vue";
import SkeletonSwitch from "@/components/base/SkeletonSwitch.vue";
import EmptyState from "@/components/page/EmptyState.vue";
import InfoNote from "@/components/page/InfoNote.vue";
import { errorMessageKey } from "@/core/api/errors";
import { useAppI18n } from "@/core/i18n";
import { useFormat } from "@/core/i18n/format";

import type { OfficialCampaign } from "../api";
import { officialCampaignsQuery } from "../queries";

const { t } = useAppI18n();
const format = useFormat();

const campaigns = useQuery(officialCampaignsQuery);
const rows = computed(() => campaigns.data.value?.data ?? []);

const pathOf = (campaign: OfficialCampaign) => `/k/${toRefSegment(campaign.id, campaign.slug)}`;
const publishOf = (campaign: OfficialCampaign) => ({
  name: "marketplace-publish",
  query: { kampagne: campaign.id, art: "CAMPAIGN", zurueck: "/offiziell/kampagnen" },
});
</script>

<template>
  <SkeletonSwitch :loading="campaigns.isPending.value">
    <template #skeleton>
      <div class="grid gap-4 md:grid-cols-2">
        <Skeleton
          v-for="index in 2"
          :key="index"
          shape="block"
          class="h-40"
        />
      </div>
    </template>
    <InfoNote
      v-if="campaigns.isError.value"
      tone="danger"
    >
      {{ t(errorMessageKey(campaigns.error.value)) }}
    </InfoNote>
    <ul
      v-else-if="rows.length"
      class="grid gap-4 md:grid-cols-2"
    >
      <li
        v-for="campaign in rows"
        :key="campaign.id"
        class="card flex flex-col gap-3 p-4 md:p-5"
      >
        <div class="flex items-start justify-between gap-3">
          <div class="min-w-0">
            <h2 class="font-semibold break-words text-ink">
              {{ campaign.name }}
            </h2>
            <p class="text-sm text-ink-2">
              {{ t("official.campaigns.ruleset", { name: campaign.ruleset.name, year: campaign.ruleset.editionYear }) }}
            </p>
          </div>
          <Badge
            v-if="campaign.archivedAt"
            tone="neutral"
          >
            {{ t("official.campaigns.archived") }}
          </Badge>
        </div>
        <p
          v-if="campaign.description"
          class="line-clamp-3 text-[0.9375rem] text-ink-2"
        >
          {{ campaign.description }}
        </p>
        <p class="meta">
          {{ t("official.campaigns.changed", { date: format.date(campaign.updatedAt, "date") }) }}
        </p>
        <div class="mt-auto flex flex-wrap gap-2">
          <BaseButton
            size="md"
            icon="nav-kampagne"
            :to="pathOf(campaign)"
            data-track="official.campaign.open"
          >
            {{ t("official.campaigns.open") }}
          </BaseButton>
          <BaseButton
            v-if="!campaign.archivedAt"
            size="md"
            variant="ghost"
            icon="nav-marketplace"
            :to="publishOf(campaign)"
            data-track="official.campaign.publish"
          >
            {{ t("official.campaigns.publish") }}
          </BaseButton>
        </div>
      </li>
    </ul>
    <EmptyState
      v-else
      icon="nav-kampagne"
      :text="t('official.campaigns.empty')"
    >
      <BaseButton
        variant="primary"
        icon="aktion-hinzufuegen"
        :to="{ name: 'official-campaign-new' }"
        data-track="official.campaign.newEmpty"
      >
        {{ t("official.campaigns.create") }}
      </BaseButton>
    </EmptyState>
  </SkeletonSwitch>
  <RouterView />
</template>
