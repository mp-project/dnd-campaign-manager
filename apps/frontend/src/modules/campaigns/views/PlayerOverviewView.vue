<script setup lang="ts">
/**
 * Start page of the player view (`/k/<campaign>/spiel`): the campaign's banner, then what a player
 * needs between and before evenings: the next session (answering right there), the last one
 * played with its recap, the running quests shared with them, their own characters, what was
 * revealed to them lately and the group. The banner names the game master, the sessions played and
 * the group's characters, and leads to "Mein Charakter". Nothing here is changed but the session
 * answers.
 */
import { useQuery } from "@tanstack/vue-query";
import { computed } from "vue";

import ExpandableText from "@/components/content/ExpandableText.vue";
import SafeHtml from "@/components/content/SafeHtml.vue";
import AppBreadcrumb from "@/components/page/AppBreadcrumb.vue";
import SectionCard from "@/components/page/SectionCard.vue";
import BaseButton from "@/components/base/BaseButton.vue";
import { useCurrentCampaign } from "@/core/campaign/campaign";
import { useCampaignQuery } from "@/core/campaign/campaignQuery";
import { useAppI18n } from "@/core/i18n";
import { useCan } from "@/core/permissions/useCan";
import { membersQuery } from "@/modules/campaign-memberships/queries";
import GroupSummary from "@/modules/characters/components/GroupSummary.vue";
import OwnCharacters from "@/modules/characters/components/OwnCharacters.vue";
import { charactersQuery } from "@/modules/characters/queries";
import RecentDiscoveries from "@/modules/content-shares/components/RecentDiscoveries.vue";
import ActiveQuests from "@/modules/quests/components/ActiveQuests.vue";
import NextSession from "@/modules/sessions/components/NextSession.vue";
import PastSessions from "@/modules/sessions/components/PastSessions.vue";
import { sessionsQuery } from "@/modules/sessions/queries";

import CampaignBanner from "../components/CampaignBanner.vue";
import CampaignReadOnlyNote from "../components/CampaignReadOnlyNote.vue";
import { rulesetsQuery } from "../queries";

const { t } = useAppI18n();
const { can } = useCan();
const { campaign, campaignId, segment } = useCurrentCampaign();

const rulesets = useQuery(rulesetsQuery);
const rulesetName = computed(
  () => rulesets.data.value?.data.find((ruleset) => ruleset.id === campaign.value?.rulesetId)?.name ?? "",
);
const members = useCampaignQuery(campaignId, (id) => membersQuery(id));
const sessions = useCampaignQuery(campaignId, (id) => sessionsQuery(id));
const characters = useCampaignQuery(campaignId, (id) => charactersQuery(id));
/** "Spielleitung Greta · 4 Sessions gespielt · 3 Charaktere", once all three are known. */
const facts = computed(() => {
  const gameMaster = members.data.value?.data.find((member) => member.isOwner);
  if (!gameMaster || !sessions.data.value || !characters.data.value) return "";
  const played = sessions.data.value.filter((session) => session.state === "PLAYED").length;
  const playing = characters.data.value.filter((row) => !!row.playerId && (row.view !== "FULL" || row.status !== "ARCHIVED")).length;
  return [
    t("campaigns.overview.player.gameMaster", { name: gameMaster.displayName }),
    t("campaigns.overview.player.sessions", played, { count: played }),
    t("campaigns.overview.player.characters", playing, { count: playing }),
  ].join(" · ");
});
const myCharacter = computed(() => ({ name: "player-my-character", params: { campaign: segment.value ?? "" } }));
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
    >
      <template
        v-if="facts"
        #facts
      >
        {{ facts }}
      </template>
      <template
        v-if="campaign.role === 'PLAYER'"
        #actions
      >
        <BaseButton
          variant="outline-gold"
          icon="nav-mein-charakter"
          :to="myCharacter"
        >
          {{ t("campaigns.overview.player.myCharacter") }}
        </BaseButton>
      </template>
    </CampaignBanner>
    <CampaignReadOnlyNote class="mb-5" />

    <div class="grid gap-5 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
      <div class="flex flex-col gap-5">
        <NextSession
          :campaign-id="campaign.id"
          all
        />
        <PastSessions :campaign-id="campaign.id" />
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
