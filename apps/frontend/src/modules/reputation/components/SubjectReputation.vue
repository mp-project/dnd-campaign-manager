<script setup lang="ts">
/**
 * "Ruf der Gruppe" at a faction, person or place (its view and its editor, game master and editors
 * only, while the campaign keeps a reputation): points written out with the tier, the last change
 * and a way to the account; without an account, a way to open one for this content. Kept apart from
 * a person's attitude; it isn't explained here.
 */
import { computed, ref, toRef, useId } from "vue";
import { useRoute } from "vue-router";

import BaseButton from "@/components/base/BaseButton.vue";
import Skeleton from "@/components/base/Skeleton.vue";
import SkeletonSwitch from "@/components/base/SkeletonSwitch.vue";
import { toRefSegment } from "@dnd/contracts";
import { useCurrentCampaign } from "@/core/campaign/campaign";
import { useAppI18n } from "@/core/i18n";
import { useFormat } from "@/core/i18n/format";
import { useCan } from "@/core/permissions/useCan";

import { useReputationPoints } from "../points";
import { type ReputationSubjectRef, useReputationAccounts, useReputationShown } from "../subject";
import CreateReputationAccountDialog from "./CreateReputationAccountDialog.vue";
import ReputationMeter from "./ReputationMeter.vue";

const props = defineProps<{
  campaignId: string;
  subject: ReputationSubjectRef;
  /** In an editor section, which names it already. */
  headless?: boolean;
}>();

const { t } = useAppI18n();
const format = useFormat();
const route = useRoute();
const { can } = useCan();
const { campaign } = useCurrentCampaign();
const pointsText = useReputationPoints();
const headingId = useId();

const shown = useReputationShown(toRef(props, "subject"));
const { query, bySubject } = useReputationAccounts(() => shown.value);
const account = computed(() => bySubject.value.get(props.subject.assetId) ?? null);
const taken = computed(() => [...bySubject.value.keys()]);
const canOpen = computed(() => can("reputation.change") && !campaign.value?.readOnly);
const creating = ref(false);

const accountRoute = computed(() =>
  account.value
    ? {
        name: "campaign-reputation-account",
        params: { campaign: String(route.params.campaign ?? ""), account: toRefSegment(account.value.id) },
      }
    : null,
);

/** The last change in words: its points and why. */
const lastLine = computed(() => {
  const entry = account.value?.lastEntry;
  if (!entry) return null;
  const why =
    entry.note ??
    (entry.reversesEntryId
      ? t("reputation.sources.REVERSAL")
      : entry.causedBy
        ? t("reputation.sources.shareFrom", { name: entry.causedBy.name })
        : "");
  return { points: pointsText(entry.delta), why, at: entry.createdAt };
});
</script>

<template>
  <section
    v-if="shown"
    class="grid gap-2"
    :aria-labelledby="headless ? undefined : headingId"
    :aria-label="headless ? t('reputation.card.title') : undefined"
  >
    <h3
      v-if="!headless"
      :id="headingId"
      class="dialog-heading"
    >
      {{ t("reputation.card.title") }}
    </h3>
    <SkeletonSwitch :loading="query.isPending.value">
      <template #skeleton>
        <Skeleton shape="block" />
      </template>
      <div
        v-if="account"
        class="flex flex-col gap-2 rounded-card border border-line bg-parchment-sunk px-4 py-3"
      >
        <ReputationMeter
          :points="account.points"
          :tier="account.tier"
        />
        <p
          v-if="lastLine"
          class="text-[0.875rem] text-ink-2"
        >
          <span class="font-semibold text-ink">{{ lastLine.points }}</span>
          <template v-if="lastLine.why">
            · {{ lastLine.why }}
          </template>
          ·
          <time
            :datetime="lastLine.at"
            :title="format.date(lastLine.at, 'dateTime')"
          >{{ format.relative(lastLine.at) }}</time>
        </p>
        <BaseButton
          v-if="accountRoute"
          variant="quiet"
          size="sm"
          icon-right="aktion-weiter"
          class="self-start"
          :to="accountRoute"
        >
          {{ canOpen ? t("reputation.card.change") : t("reputation.card.open") }}
        </BaseButton>
      </div>
      <div
        v-else
        class="flex flex-wrap items-center gap-3 text-ink-2"
      >
        <p>{{ t("reputation.card.none") }}</p>
        <BaseButton
          v-if="canOpen"
          size="sm"
          icon="ui-scale"
          @click="creating = true"
        >
          {{ t("reputation.create.action") }}
        </BaseButton>
      </div>
    </SkeletonSwitch>
    <CreateReputationAccountDialog
      v-if="canOpen"
      v-model="creating"
      :campaign-id="campaignId"
      :taken="taken"
      :subject-asset-id="subject.assetId"
    />
  </section>
</template>
