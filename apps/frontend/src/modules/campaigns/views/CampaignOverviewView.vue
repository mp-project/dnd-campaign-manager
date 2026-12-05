<script setup lang="ts">
/**
 * Start page of a campaign, for the game master and in the player view: banner with ruleset,
 * name and role, what it's about, the party (members), the campaign's state (game day, long
 * rests) and the next session (empty until sessions exist). Campaigns have no picture yet, so
 * the banner is the navy band with the compass rose. The game master changes name and game state
 * in the value editor and the description in place (`RichTextField`), not in the player view and
 * not while the campaign is read-only (archived, or over its owner's plan, which a note explains).
 */
import { useMutation, useQuery, useQueryClient } from "@tanstack/vue-query";
import { computed } from "vue";
import { useRoute } from "vue-router";

import SkeletonSwitch from "@/components/base/SkeletonSwitch.vue";
import ListSkeleton from "@/components/data/ListSkeleton.vue";
import Avatar from "@/components/base/Avatar.vue";
import EditableValue from "@/components/base/EditableValue.vue";
import StatusBadge from "@/components/base/StatusBadge.vue";
import RichTextField from "@/components/editor/RichTextField.vue";
import WingSeal from "@/components/layout/WingSeal.vue";
import AppBreadcrumb from "@/components/page/AppBreadcrumb.vue";
import InfoNote from "@/components/page/InfoNote.vue";
import SectionCard from "@/components/page/SectionCard.vue";
import StatTile from "@/components/data/StatTile.vue";
import { errorMessageKey } from "@/core/api/errors";
import BaseButton from "@/components/base/BaseButton.vue";
import { campaignQuery, myCampaignsQuery, useCurrentCampaign } from "@/core/campaign/campaign";
import { useCampaignQuery } from "@/core/campaign/campaignQuery";
import { editValues } from "@/core/ui/valueEditor";
import { useCan } from "@/core/permissions/useCan";
import { useAppI18n } from "@/core/i18n";
import { useFormat } from "@/core/i18n/format";
import { membersQuery } from "@/modules/campaign-memberships/queries";

import RoleBadge from "../components/RoleBadge.vue";
import { type CampaignStatus, updateCampaign } from "../api";
import { rulesetsQuery } from "../queries";

const { t } = useAppI18n();
const { date, number } = useFormat();
const { campaign } = useCurrentCampaign();
const route = useRoute();
const { can } = useCan();
/** Only the game master invites, not from the player view and not while the campaign is read-only. */
const canInvite = computed(
  () => route.meta.area === "campaign" && can("campaignInvitations.create") && !campaign.value?.readOnly,
);
/** The game master edits in the campaign area; read-only campaigns (archived, over the plan) stay as they are. */
const canEdit = computed(
  () => route.meta.area === "campaign" && can("campaigns.update") && !!campaign.value && !campaign.value.readOnly,
);
const queryClient = useQueryClient();

const NAME_MAX = 120;
const DESCRIPTION_MAX = 2000;
const STATUSES: CampaignStatus[] = ["PREPARING", "ACTIVE", "PAUSED", "COMPLETED"];

const updateMutation = useMutation({
  mutationFn: (args: Parameters<typeof updateCampaign>) => updateCampaign(...args),
});

/** Sends one change with the version; a 412 stays in the editor with its message and reloads. */
async function change(body: { name?: string; description?: string | null; status?: CampaignStatus }): Promise<void> {
  const current = campaign.value;
  if (!current) return;
  try {
    await updateMutation.mutateAsync([current.id, { ...body, expectedVersion: current.version }]);
  } finally {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: campaignQuery(current.id).queryKey }),
      queryClient.invalidateQueries({ queryKey: myCampaignsQuery.queryKey }),
    ]);
  }
}

function editName(anchor: HTMLElement): void {
  editValues(anchor, {
    title: t("campaigns.overview.edit.name"),
    fields: [{ key: "name", label: t("campaigns.overview.edit.nameLabel"), type: "text", value: campaign.value?.name ?? "", required: true }],
    onSave: (values) => {
      const name = String(values.name).trim().slice(0, NAME_MAX);
      return name && name !== campaign.value?.name ? change({ name }) : undefined;
    },
  });
}

function editStatus(anchor: HTMLElement): void {
  editValues(anchor, {
    title: t("campaigns.overview.edit.status"),
    fields: [
      {
        key: "status",
        label: t("campaigns.overview.edit.statusLabel"),
        type: "select",
        value: campaign.value?.status ?? "ACTIVE",
        // i18n-dynamic: common.status.*
        options: STATUSES.map((status) => ({ value: status, label: t(`common.status.${status}`) })),
      },
    ],
    // i18n-dynamic: campaign-settings.general.statusHints.*
    preview: (values) => t(`campaign-settings.general.statusHints.${values.status as CampaignStatus}`),
    onSave: (values) => {
      const status = values.status as CampaignStatus;
      return status !== campaign.value?.status ? change({ status }) : undefined;
    },
  });
}

const rulesets = useQuery(rulesetsQuery);
const members = useCampaignQuery(() => campaign.value?.id, membersQuery);

const rulesetName = computed(
  () => rulesets.data.value?.data.find((ruleset) => ruleset.id === campaign.value?.rulesetId)?.name ?? "",
);
// Players get a slimmer view without status, which lists active members only.
const activeMembers = computed(() =>
  (members.data.value?.data ?? []).filter((member) => !("status" in member) || member.status === "ACTIVE"),
);
const breadcrumb = computed(() => [
  { label: t("campaigns.nav.dashboard"), to: "/dashboard" },
  { label: campaign.value?.name ?? "" },
]);

function initials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join("");
}
</script>

<template>
  <template v-if="campaign">
    <AppBreadcrumb :items="breadcrumb" />
    <section class="relative mb-5 overflow-hidden rounded-card border border-gold bg-navy-950 text-parchment">
      <WingSeal
        :size="220"
        tone="navy"
        class="pointer-events-none absolute -top-10 -right-10 opacity-40"
      />
      <div class="relative flex flex-col gap-2 p-4 md:p-6">
        <p
          v-if="rulesetName"
          class="eyebrow text-gold-light"
        >
          {{ t("campaigns.overview.eyebrow", { ruleset: rulesetName }) }}
        </p>
        <h1 class="page-title text-parchment-card! min-w-0 break-words">
          <EditableValue
            :editable="canEdit"
            :label="t('campaigns.overview.edit.name')"
            @edit="editName"
          >
            {{ campaign.name }}
          </EditableValue>
        </h1>
        <div class="flex flex-wrap items-center gap-2">
          <RoleBadge
            v-if="campaign.role"
            :role="campaign.role"
          />
          <EditableValue
            v-if="canEdit"
            :label="t('campaigns.overview.edit.status')"
            @edit="editStatus"
          >
            <StatusBadge :status="campaign.status" />
          </EditableValue>
          <StatusBadge
            v-else-if="campaign.status !== 'ACTIVE'"
            :status="campaign.status"
          />
          <StatusBadge
            v-if="campaign.archivedAt"
            status="ARCHIVED"
          />
          <span class="text-[0.9375rem] text-parchment/80">{{ t("campaigns.overview.createdAt", { date: date(campaign.createdAt) }) }}</span>
        </div>
      </div>
    </section>
    <!-- Over the owner's plan: the owner learns where to choose, everybody else why nothing changes. -->
    <InfoNote
      v-if="campaign.readOnly === 'PLAN_LIMIT'"
      tone="warn"
      class="mb-5"
    >
      <template v-if="campaign.isOwner">
        {{ t("campaigns.overview.overPlan.owner") }}
        <RouterLink
          :to="{ name: 'account-subscription' }"
          class="font-medium underline underline-offset-4"
          data-track="campaign.overPlan.choose"
        >
          {{ t("campaigns.overview.overPlan.choose") }}
        </RouterLink>
      </template>
      <template v-else>
        {{ t("campaigns.overview.overPlan.member") }}
      </template>
    </InfoNote>

    <div class="grid gap-5 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
      <div class="flex flex-col gap-5">
        <SectionCard
          :title="t('campaigns.overview.about')"
          icon="nav-kampagne"
        >
          <RichTextField
            :value="campaign.description"
            :html="campaign.descriptionHtml"
            :editable="canEdit"
            :label="t('campaigns.overview.about')"
            :empty="canEdit ? t('campaigns.overview.edit.addDescription') : t('campaigns.overview.noDescription')"
            :placeholder="t('campaigns.overview.edit.descriptionPlaceholder')"
            :max-length="DESCRIPTION_MAX"
            :save="(markdown) => change({ description: markdown || null })"
          />
        </SectionCard>

        <SectionCard
          :title="t('campaigns.overview.nextSession')"
          icon="nav-sessions"
        >
          <p class="text-ink-2">
            {{ t("campaigns.overview.nextSessionEmpty") }}
          </p>
        </SectionCard>
      </div>

      <div class="flex flex-col gap-5">
        <SectionCard
          :title="t('campaigns.overview.group')"
          icon="nav-charaktere"
        >
          <template
            v-if="canInvite"
            #header-actions
          >
            <BaseButton
              size="sm"
              icon="aktion-hinzufuegen"
              :to="{ name: 'campaign-overview-invite' }"
            >
              {{ t("campaigns.overview.invite") }}
            </BaseButton>
          </template>
          <SkeletonSwitch
            v-if="members.isPending.value"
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
            v-else-if="members.isError.value"
            tone="danger"
          >
            {{ t(errorMessageKey(members.error.value)) }}
          </InfoNote>
          <p
            v-else-if="activeMembers.length === 0"
            class="text-ink-2"
          >
            {{ t("campaigns.overview.groupEmpty") }}
          </p>
          <ul
            v-else
            class="flex flex-col gap-2"
          >
            <li
              v-for="member in activeMembers"
              :key="member.id"
              class="flex items-center gap-3 rounded-control border border-line bg-parchment p-2.5"
            >
              <Avatar
                :initials="initials(member.displayName)"
                :size="40"
              />
              <span class="min-w-0 flex-1">
                <span class="name-link block truncate">{{ member.displayName }}</span>
                <span class="meta block truncate">{{ member.userTag }}</span>
              </span>
              <RoleBadge :role="member.isOwner ? 'OWNER' : member.role" />
            </li>
          </ul>
        </SectionCard>

        <SectionCard
          :title="t('campaigns.overview.state')"
          icon="ui-calendar"
        >
          <div class="grid grid-cols-2">
            <StatTile
              :label="t('campaigns.overview.gameDay')"
              :value="number(campaign.currentGameDay)"
              icon="ui-calendar"
            />
            <StatTile
              :label="t('campaigns.overview.longRests')"
              :value="number(campaign.longRestCount)"
              icon="ui-hourglass"
            />
          </div>
        </SectionCard>
      </div>
    </div>
  </template>
  <!-- The invite drawer (child route) lies over the overview. -->
  <RouterView :key="$route.fullPath" />
</template>
