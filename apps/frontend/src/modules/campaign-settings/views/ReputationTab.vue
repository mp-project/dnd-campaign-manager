<script setup lang="ts">
/**
 * Whether the campaign keeps the group's reputation with factions, persons and places (game
 * master), and which tiers the points fall into. The switch saves at once and tells at itself how it went; one that didn't go through
 * keeps its position and brings a save button that sends it again. Switched off, the accounts stay
 * and come back as they were.
 */
import { useMutation, useQueryClient } from "@tanstack/vue-query";
import { computed } from "vue";
import { useRoute } from "vue-router";

import BaseButton from "@/components/base/BaseButton.vue";
import SegmentedControl from "@/components/base/SegmentedControl.vue";
import SkeletonSwitch from "@/components/base/SkeletonSwitch.vue";
import FormSkeleton from "@/components/page/FormSkeleton.vue";
import FieldSaveState from "@/components/base/FieldSaveState.vue";
import ToggleSwitch from "@/components/base/ToggleSwitch.vue";
import UnsavedChangesDialog from "@/components/content/UnsavedChangesDialog.vue";
import FormFooter from "@/components/page/FormFooter.vue";
import InfoNote from "@/components/page/InfoNote.vue";
import SectionCard from "@/components/page/SectionCard.vue";
import VersionConflictNote from "@/components/page/VersionConflictNote.vue";
import { errorMessageKey } from "@/core/api/errors";
import { campaignKey } from "@/core/api/queryClient";
import { useCurrentCampaign } from "@/core/campaign/campaign";
import { useCampaignQuery } from "@/core/campaign/campaignQuery";
import { useAppI18n } from "@/core/i18n";
import type { MessageKey } from "@/core/i18n/keys";
import { useLeaveGuard } from "@/core/ui/leaveGuard";
import { useVersionedForm } from "@/core/ui/versionedForm";
import ReputationTierBadge from "@/modules/reputation/components/ReputationTierBadge.vue";
import { REPUTATION_MAX, REPUTATION_TIERS, signed } from "@/modules/reputation/model";
import { useReputationPoints } from "@/modules/reputation/points";

import { type ReputationSettings, updateReputationSettings } from "../api";
import { settingsQuery } from "../queries";

type Right = "enabled";
/** Every setting of the section; each saves at once. */
const KEYS: (keyof ReputationSettings)[] = ["enabled", "sharePercent"];
const SHARE_PERCENTS = [0, 10, 25, 50] as const satisfies readonly ReputationSettings["sharePercent"][];

const pointsText = useReputationPoints();
/** Each tier from its lower bound to just below the next one's. */
const tierRanges = REPUTATION_TIERS.map((entry, index) => ({
  tier: entry.tier,
  from: entry.min,
  to: (REPUTATION_TIERS[index + 1]?.min ?? REPUTATION_MAX + 1) - 1,
}));

const RIGHTS: { key: Right; label: MessageKey; hint: MessageKey }[] = [
  {
    key: "enabled",
    label: "campaign-settings.reputation.enabled",
    hint: "campaign-settings.reputation.enabledHint",
  },
];

const { t } = useAppI18n();
const route = useRoute();
const queryClient = useQueryClient();
const { campaign, campaignId } = useCurrentCampaign();
const readOnly = computed(() => !!campaign.value?.readOnly);
const settings = useCampaignQuery(campaignId, settingsQuery);
const shareOptions = computed(() =>
  SHARE_PERCENTS.map((value) => ({
    value,
    label: value === 0 ? t("campaign-settings.reputation.share.off") : t("campaign-settings.reputation.share.percent", { percent: value }),
  })),
);

const updateMutation = useMutation({
  mutationFn: (args: Parameters<typeof updateReputationSettings>) => updateReputationSettings(...args),
});

/** Sends the given rights against the version the settings have now. */
async function store(rights: Partial<ReputationSettings>): Promise<void> {
  const loaded = settings.data.value;
  const id = campaignId.value;
  if (!loaded || !id || Object.keys(rights).length === 0) return;
  const updated = await updateMutation.mutateAsync([id, { ...rights, expectedVersion: loaded.version }]);
  queryClient.setQueryData(settingsQuery(id).queryKey, updated);
  // The reputation page answers only while it is on.
  await queryClient.invalidateQueries({ queryKey: campaignKey(id, "reputation") });
}

const reload = async () => {
  if (campaignId.value) await queryClient.invalidateQueries({ queryKey: settingsQuery(campaignId.value).queryKey });
};

/** Newer settings (realtime) only replace an untouched switch. */
const editing = useVersionedForm<ReputationSettings>({
  stored: () => (settings.data.value ? { ...settings.data.value.reputation } : null),
  blank: () => ({ enabled: false, sharePercent: 25 }),
  key: () => campaignId.value,
  instant: {
    keys: KEYS,
    send: (key, value) => store({ [key]: value }),
    reload,
  },
});
const { form, saved, failure, busy, conflict } = editing;
// Another tab or page asks first while a switch isn't saved.
const leaveGuard = useLeaveGuard(() => editing.unsaved.value);

/** Sends again what didn't go through at once (the button shows only then). */
async function save(): Promise<void> {
  await editing.submit(
    () => {
      const stored = settings.data.value?.reputation;
      if (!stored) return Promise.resolve();
      return store(Object.fromEntries(KEYS.filter((key) => form[key] !== stored[key]).map((key) => [key, form[key]])));
    },
    { reload },
  );
}
</script>

<template>
  <SkeletonSwitch
    v-if="settings.isPending.value"
    loading
  >
    <template #skeleton>
      <FormSkeleton
        no-footer
        :fields="2"
      />
    </template>
  </SkeletonSwitch>
  <InfoNote
    v-else-if="settings.isError.value"
    tone="danger"
  >
    {{ t(errorMessageKey(settings.error.value)) }}
  </InfoNote>
  <form
    v-else-if="settings.data.value"
    novalidate
    @submit.prevent="save"
  >
    <SectionCard
      :title="t('campaign-settings.reputation.title')"
      icon="ui-scale"
    >
      <p class="mb-2 text-ink-2">
        {{ t("campaign-settings.reputation.intro") }}
      </p>
      <div class="flex flex-col divide-y divide-line">
        <div
          v-for="right in RIGHTS"
          :key="right.key"
          class="flex flex-col gap-1 py-2"
        >
          <ToggleSwitch
            v-model="form[right.key]"
            :label="t(right.label)"
            :description="t(right.hint)"
            :disabled="readOnly"
          />
          <FieldSaveState :name="right.key" />
        </div>
      </div>
      <BaseButton
        v-if="settings.data.value.reputation.enabled"
        variant="quiet"
        size="sm"
        icon-right="aktion-weiter"
        class="mt-2 self-start"
        :to="{ name: 'campaign-reputation', params: { campaign: route.params.campaign } }"
      >
        {{ t("campaign-settings.reputation.toPage") }}
      </BaseButton>
    </SectionCard>
    <SectionCard
      :title="t('campaign-settings.reputation.share.title')"
      icon="nav-fraktionen"
      class="mt-4"
    >
      <p class="mb-3 text-ink-2">
        {{ t("campaign-settings.reputation.share.intro") }}
      </p>
      <div class="flex flex-col gap-2">
        <SegmentedControl
          v-model="form.sharePercent"
          :options="shareOptions"
          :label="t('campaign-settings.reputation.share.label')"
          :disabled="readOnly"
        />
        <FieldSaveState name="sharePercent" />
      </div>
    </SectionCard>
    <SectionCard
      :title="t('campaign-settings.reputation.tiers.title')"
      icon="ui-star"
      class="mt-4"
    >
      <p class="mb-3 text-ink-2">
        {{ t("campaign-settings.reputation.tiers.intro") }}
      </p>
      <ul class="flex flex-col divide-y divide-line">
        <li
          v-for="range in [...tierRanges].reverse()"
          :key="range.tier"
          class="flex flex-wrap items-center justify-between gap-2 py-2"
        >
          <ReputationTierBadge :tier="range.tier" />
          <span class="tabular-nums text-ink">{{ t("campaign-settings.reputation.tiers.range", { from: signed(range.from), to: pointsText(range.to) }) }}</span>
        </li>
      </ul>
    </SectionCard>
    <div class="mt-4 flex flex-col gap-2">
      <InfoNote
        v-if="saved"
        tone="ok"
        announce
      >
        {{ t("campaign-settings.reputation.saved") }}
      </InfoNote>
      <VersionConflictNote
        v-if="conflict"
        :busy="busy"
        :asked="editing.asked.value"
        @reload="editing.discard()"
        @keep="editing.keep(save)"
      />
      <InfoNote
        v-else-if="failure"
        tone="danger"
        announce
      >
        {{ failure }}
      </InfoNote>
    </div>
    <FormFooter
      v-if="!readOnly && (editing.dirty.value || busy)"
      :busy="busy"
      :unchanged="!editing.dirty.value"
      @discard="editing.discard()"
    />
  </form>
  <UnsavedChangesDialog :guard="leaveGuard" />
</template>
