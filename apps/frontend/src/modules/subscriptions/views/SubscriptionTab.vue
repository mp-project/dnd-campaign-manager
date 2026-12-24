<script setup lang="ts">
/**
 * The own plan: which one and until when, how much of its limits is used (per account and per own
 * campaign, archived ones included) and every plan compared. All numbers come from the API (the
 * catalog lives in the backend); only the account itself gets here. Over the plan's campaign limit
 * the owner chooses which campaigns stay writable. Changing plans comes with payments, so its
 * button is a placeholder. In the test phase (`inTestPhase`) the team gives out the plans: a note
 * says so, and the comparison is greyed out.
 */
import { useQuery } from "@tanstack/vue-query";
import { computed } from "vue";

import Badge from "@/components/base/Badge.vue";
import BaseButton from "@/components/base/BaseButton.vue";
import SkeletonSwitch from "@/components/base/SkeletonSwitch.vue";
import UsageMeter from "@/components/data/UsageMeter.vue";
import FormSkeleton from "@/components/page/FormSkeleton.vue";
import InfoNote from "@/components/page/InfoNote.vue";
import SectionCard from "@/components/page/SectionCard.vue";
import { inTestPhase } from "@/core/appVersion";
import { useFormat } from "@/core/i18n/format";
import { useAppI18n } from "@/core/i18n";

import type { Entitlement, EntitlementKey } from "../api";
import WritableCampaignsCard from "../components/WritableCampaignsCard.vue";
import { ENTITLEMENT_LABELS, PLAN_LABELS } from "../entitlements";
import { mySubscriptionQuery } from "../queries";

const { t } = useAppI18n();
const format = useFormat();
const subscription = useQuery(mySubscriptionQuery);

const data = computed(() => subscription.data.value);
const valueText = (unit: Entitlement["unit"], value: number) => (unit === "bytes" ? format.bytes(value) : format.number(value));
const byKey = (key: EntitlementKey) => data.value?.entitlements.find((entry) => entry.key === key);

/** Limits counted for the whole account, as bars. */
const accountUsage = computed(() =>
  (data.value?.entitlements ?? []).filter((entry): entry is Entitlement & { used: number } => entry.used !== null),
);
const perCampaign = computed(() => byKey("media.campaignBytes"));
const compareRows = computed(() =>
  (data.value?.entitlements ?? []).map((entry) => ({
    key: entry.key,
    label: t(ENTITLEMENT_LABELS[entry.key]),
    values: (data.value?.plans ?? []).map((plan) => ({
      plan: plan.plan,
      text: valueText(entry.unit, plan.values.find((value) => value.key === entry.key)?.value ?? 0),
    })),
  })),
);
</script>

<template>
  <SkeletonSwitch :loading="subscription.isPending.value">
    <template #skeleton>
      <FormSkeleton
        :fields="4"
        no-footer
      />
    </template>
    <InfoNote
      v-if="!data"
      tone="danger"
    >
      {{ t("subscriptions.page.loadFailed") }}
    </InfoNote>
    <div
      v-else
      class="grid gap-5 md:gap-6"
    >
      <InfoNote
        v-if="inTestPhase"
        icon="ui-info"
      >
        {{ t("subscriptions.page.testPhase") }}
      </InfoNote>
      <SectionCard
        :title="t('subscriptions.page.current')"
        icon="ui-credit-card"
      >
        <div class="flex flex-wrap items-center justify-between gap-4">
          <div class="grid gap-1">
            <p class="flex items-center gap-2">
              <span class="font-display text-[1.5rem] text-heading">{{ t(PLAN_LABELS[data.plan]) }}</span>
            </p>
            <p class="text-ink-2">
              <template v-if="data.plan === 'FREE'">
                {{ t("subscriptions.page.free") }}
              </template>
              <template v-else-if="data.expiresAt">
                {{ t("subscriptions.page.runsUntil", { date: format.date(data.expiresAt, "dateLong") }) }}
              </template>
              <template v-else>
                {{ t("subscriptions.page.runsOn") }}
              </template>
            </p>
          </div>
          <div class="grid justify-items-start gap-1 md:justify-items-end">
            <BaseButton
              variant="secondary"
              disabled
              aria-describedby="subscription-change-soon"
              data-track="subscription.change"
            >
              {{ t("subscriptions.page.change") }}
            </BaseButton>
            <span
              id="subscription-change-soon"
              class="text-[0.875rem] text-ink-2"
            >{{ t(inTestPhase ? "subscriptions.page.changeTestPhase" : "subscriptions.page.changeSoon") }}</span>
          </div>
        </div>
      </SectionCard>

      <WritableCampaignsCard />

      <SectionCard
        :title="t('subscriptions.page.usage')"
        :subtitle="t('subscriptions.page.usageHint')"
        icon="ui-database"
      >
        <div class="grid gap-5">
          <UsageMeter
            v-for="entry in accountUsage"
            :key="entry.key"
            :label="t(ENTITLEMENT_LABELS[entry.key])"
            :used="entry.used"
            :limit="entry.value"
            :used-text="valueText(entry.unit, entry.used)"
            :limit-text="valueText(entry.unit, entry.value)"
          />
          <div
            v-if="perCampaign?.campaigns"
            class="grid gap-3"
          >
            <h3 class="text-heading">
              {{ t("subscriptions.page.perCampaign") }}
            </h3>
            <p
              v-if="!perCampaign.campaigns.length"
              class="text-ink-2"
            >
              {{ t("subscriptions.page.noCampaigns") }}
            </p>
            <div
              v-for="campaign in perCampaign.campaigns"
              :key="campaign.campaignId"
              class="grid gap-1"
            >
              <Badge
                v-if="campaign.archived"
                class="justify-self-start"
              >
                {{ t("subscriptions.page.archived") }}
              </Badge>
              <UsageMeter
                :label="campaign.name"
                :used="campaign.used"
                :limit="perCampaign.value"
                :used-text="format.bytes(campaign.used)"
                :limit-text="format.bytes(perCampaign.value)"
              />
            </div>
          </div>
        </div>
      </SectionCard>

      <SectionCard
        :title="t('subscriptions.page.compare')"
        icon="ui-scale"
        :class="inTestPhase && 'is-test-phase'"
      >
        <div class="overflow-x-auto">
          <table class="table w-full">
            <caption class="sr-only">
              {{ t("subscriptions.page.compareCaption") }}
            </caption>
            <thead>
              <tr>
                <th scope="col">
                  {{ t("subscriptions.page.entitlement") }}
                </th>
                <th
                  v-for="plan in data.plans"
                  :key="plan.plan"
                  scope="col"
                  :class="plan.plan === data.plan && 'is-own'"
                >
                  <span class="flex flex-wrap items-center gap-2">
                    {{ t(PLAN_LABELS[plan.plan]) }}
                    <Badge
                      v-if="plan.plan === data.plan"
                      tone="gold"
                    >{{ t("subscriptions.page.yours") }}</Badge>
                  </span>
                </th>
              </tr>
            </thead>
            <tbody>
              <tr
                v-for="row in compareRows"
                :key="row.key"
              >
                <th
                  scope="row"
                  class="font-normal"
                >
                  {{ row.label }}
                </th>
                <td
                  v-for="value in row.values"
                  :key="value.plan"
                  :class="['whitespace-nowrap', value.plan === data.plan && 'is-own']"
                >
                  {{ value.text }}
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </SectionCard>
    </div>
  </SkeletonSwitch>
</template>

<style scoped>
.is-own {
  background: var(--color-parchment-sunk);
}

.is-test-phase {
  opacity: 0.6;
  filter: grayscale(1);
}
</style>
