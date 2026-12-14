<script setup lang="ts">
/**
 * Start page of the player view (`/k/<campaign>/spiel`): the campaign's banner, then what a player
 * needs between and before evenings: the next session (answering right there), the last one
 * played with its recap, the running quests shared with them, their own characters, what was
 * revealed to them lately and the group. Nothing here is changed but the session answer.
 */
import { useQuery } from "@tanstack/vue-query";
import { computed } from "vue";

import ExpandableText from "@/components/content/ExpandableText.vue";
import SafeHtml from "@/components/content/SafeHtml.vue";
import AppBreadcrumb from "@/components/page/AppBreadcrumb.vue";
import SectionCard from "@/components/page/SectionCard.vue";
import { useCurrentCampaign } from "@/core/campaign/campaign";
import { useAppI18n } from "@/core/i18n";
import { useCan } from "@/core/permissions/useCan";
import GroupSummary from "@/modules/characters/components/GroupSummary.vue";
import OwnCharacters from "@/modules/characters/components/OwnCharacters.vue";
import RecentDiscoveries from "@/modules/content-shares/components/RecentDiscoveries.vue";
import ActiveQuests from "@/modules/quests/components/ActiveQuests.vue";
import LastSession from "@/modules/sessions/components/LastSession.vue";
import NextSession from "@/modules/sessions/components/NextSession.vue";

import CampaignBanner from "../components/CampaignBanner.vue";
import CampaignReadOnlyNote from "../components/CampaignReadOnlyNote.vue";
import { rulesetsQuery } from "../queries";

const { t } = useAppI18n();
const { can } = useCan();
const { campaign } = useCurrentCampaign();

const rulesets = useQuery(rulesetsQuery);
const rulesetName = computed(
  () => rulesets.data.value?.data.find((ruleset) => ruleset.id === campaign.value?.rulesetId)?.name ?? "",
);
const breadcrumb = computed(() => [
  { label: t("campaigns.nav.dashboard"), to: "/dashboard" },
  { label: campaign.value?.name ?? "" },
]);
</script>

<template>
  <template v-if="campaign">
    <AppBreadcrumb :items="breadcrumb" />
    <CampaignBanner
      :campaign="campaign"
      :ruleset-name="rulesetName"
    />
    <CampaignReadOnlyNote class="mb-5" />

    <div class="grid gap-5 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
      <div class="flex flex-col gap-5">
        <NextSession :campaign-id="campaign.id" />
        <LastSession :campaign-id="campaign.id" />
        <ActiveQuests :campaign-id="campaign.id" />
        <SectionCard
          v-if="campaign.descriptionHtml"
          :title="t('campaigns.overview.about')"
          icon="nav-kampagne"
        >
          <ExpandableText>
            <SafeHtml :html="campaign.descriptionHtml" />
          </ExpandableText>
        </SectionCard>
      </div>
      <div class="flex flex-col gap-5">
        <!-- Only players have characters of their own (game master and editors look at the view). -->
        <OwnCharacters
          v-if="campaign.role === 'PLAYER'"
          :campaign-id="campaign.id"
          :can-create="can('characters.create') && !campaign.readOnly"
        />
        <RecentDiscoveries :campaign-id="campaign.id" />
        <GroupSummary :campaign-id="campaign.id" />
      </div>
    </div>
  </template>
</template>
