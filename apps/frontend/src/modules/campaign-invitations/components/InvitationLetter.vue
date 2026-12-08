<script setup lang="ts">
/**
 * The invitation a letter is about (the letter dialog shows it for `CAMPAIGN_INVITATION`): while it is open the campaign, role and
 * deadline with accept and decline (accepting opens the campaign); once the account is a member a
 * way into the campaign; otherwise that it can't be answered any more (answered, expired or taken
 * back). Emits `done` when the letter can close (the campaign opens).
 */
import { useQuery } from "@tanstack/vue-query";
import { computed, ref } from "vue";

import SkeletonSwitch from "@/components/base/SkeletonSwitch.vue";
import Skeleton from "@/components/base/Skeleton.vue";
import BaseButton from "@/components/base/BaseButton.vue";
import InfoNote from "@/components/page/InfoNote.vue";
import { campaignHomePath, roleMessageKey, useMyCampaigns } from "@/core/campaign/campaign";
import { useAppI18n } from "@/core/i18n";
import { useFormat } from "@/core/i18n/format";
import type { LetterSubject } from "@/core/letters";

import { useAnswerInvitation } from "../answer";
import { myInvitationsQuery } from "../queries";

const props = defineProps<{ letter: LetterSubject }>();
const emit = defineEmits<{ done: [] }>();

const { t } = useAppI18n();
const { date } = useFormat();
// Loaded before the letter showed (`prepare` of its kind), so the cache is newer than the letter.
const invitations = useQuery(myInvitationsQuery);
const campaigns = useMyCampaigns();
const invitationId = computed(() => props.letter.subjectId ?? "");
const { busy, failure, accept, decline } = useAnswerInvitation();
const declined = ref(false);

const pending = computed(() => invitations.data.value?.data.find((entry) => entry.invitationId === invitationId.value) ?? null);
const membership = computed(() => campaigns.data.value?.data.find((entry) => entry.id === props.letter.campaignId) ?? null);
const loading = computed(() => invitations.isPending.value || campaigns.isPending.value);

async function onAccept(): Promise<void> {
  if (await accept(invitationId.value)) emit("done");
}

async function onDecline(): Promise<void> {
  declined.value = await decline(invitationId.value);
}
</script>

<template>
  <div>
    <SkeletonSwitch
      v-if="loading"
      loading
    >
      <template #skeleton>
        <div class="flex flex-col gap-3 rounded-control bg-parchment-sunk p-3">
          <Skeleton :lines="2" />
          <div class="flex gap-2">
            <Skeleton
              shape="chip"
              width="7rem"
            />
            <Skeleton
              shape="chip"
              width="6rem"
            />
          </div>
        </div>
      </template>
    </SkeletonSwitch>
    <div
      v-else-if="pending"
      class="rounded-control bg-parchment-sunk p-3"
    >
      <p class="eyebrow text-brand">
        {{ t("campaign-invitations.letter.eyebrow") }}
      </p>
      <p class="font-heading text-[1.0625rem] font-bold text-heading">
        {{ pending.campaignName }}
      </p>
      <p class="meta mt-1">
        {{ t("campaign-invitations.letter.details", { role: t(roleMessageKey(pending.role)), date: date(pending.expiresAt, "dateTime") }) }}
      </p>
      <div class="mt-3 flex flex-wrap gap-2">
        <BaseButton
          variant="primary"
          icon="ui-check"
          :disabled="busy !== null"
          @click="onAccept"
        >
          {{ t("campaign-invitations.mine.accept") }}
        </BaseButton>
        <BaseButton
          :disabled="busy !== null"
          @click="onDecline"
        >
          {{ t("campaign-invitations.mine.decline") }}
        </BaseButton>
      </div>
    </div>
    <InfoNote
      v-else-if="declined"
      tone="info"
      announce
    >
      {{ t("campaign-invitations.letter.declined") }}
    </InfoNote>
    <div
      v-else-if="membership"
      class="flex flex-wrap items-center gap-3"
    >
      <InfoNote
        tone="ok"
        class="flex-1"
      >
        {{ t("campaign-invitations.letter.member") }}
      </InfoNote>
      <BaseButton
        variant="primary"
        icon="aktion-weiter"
        :to="campaignHomePath(membership)"
        @click="emit('done')"
      >
        {{ t("campaign-invitations.accept.toCampaign") }}
      </BaseButton>
    </div>
    <InfoNote v-else>
      {{ t("campaign-invitations.letter.closed") }}
    </InfoNote>
    <InfoNote
      v-if="failure"
      tone="danger"
      announce
      class="mt-3"
    >
      {{ failure }}
    </InfoNote>
  </div>
</template>
