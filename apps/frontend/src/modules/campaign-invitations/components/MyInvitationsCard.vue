<script setup lang="ts">
/**
 * The signed-in account's pending invitations on the dashboard: campaign, who invited, the role
 * and until when; accept opens the campaign, decline drops the invitation. One that was taken
 * back or expired meanwhile says so and leaves the list. It sits in the dashboard's side column, so
 * it says so when there is none (as in the clickdummy). Accept and decline sit below the campaign,
 * which fits the narrow column. Emits `count` (pending invitations), so the dashboard can put the
 * card first on narrow screens while something waits.
 */
import { useQuery } from "@tanstack/vue-query";
import { computed, ref, watch } from "vue";

import SkeletonSwitch from "@/components/base/SkeletonSwitch.vue";
import ListSkeleton from "@/components/data/ListSkeleton.vue";
import BaseButton from "@/components/base/BaseButton.vue";
import InfoNote from "@/components/page/InfoNote.vue";
import SectionCard from "@/components/page/SectionCard.vue";
import { roleMessageKey } from "@/core/campaign/campaign";
import { useAppI18n } from "@/core/i18n";
import { useFormat } from "@/core/i18n/format";

import { useAnswerInvitation } from "../answer";
import type { MyInvitation } from "../api";
import { myInvitationsQuery } from "../queries";

const { t } = useAppI18n();
const { date } = useFormat();
const invitations = useQuery(myInvitationsQuery);
const list = computed(() => invitations.data.value?.data ?? []);
const emit = defineEmits<{ count: [count: number] }>();
watch(() => list.value.length, (count) => emit("count", count), { immediate: true });
const { busy, failure, accept: acceptInvitation, decline: declineInvitation } = useAnswerInvitation();
const notice = ref("");

async function accept(invitation: MyInvitation): Promise<void> {
  notice.value = "";
  await acceptInvitation(invitation.invitationId);
}

async function decline(invitation: MyInvitation): Promise<void> {
  notice.value = "";
  if (await declineInvitation(invitation.invitationId)) {
    notice.value = t("campaign-invitations.mine.declined", { campaign: invitation.campaignName });
  }
}
</script>

<template>
  <SectionCard
    :title="list.length ? t('campaign-invitations.mine.count', list.length, { count: list.length }) : t('campaign-invitations.mine.title')"
    icon="ui-mail"
  >
    <ul class="flex flex-col divide-y divide-line">
      <li
        v-for="invitation in list"
        :key="invitation.invitationId"
        class="flex flex-col gap-3 py-3 first:pt-0 last:pb-0"
      >
        <div class="min-w-0 flex-1">
          <p class="truncate font-heading text-[1.0625rem] text-heading">
            {{ invitation.campaignName }}
          </p>
          <p class="meta">
            {{
              invitation.invitedByName
                ? t("campaign-invitations.mine.from", { name: invitation.invitedByName, role: t(roleMessageKey(invitation.role)) })
                : t("campaign-invitations.mine.fromUnknown", { role: t(roleMessageKey(invitation.role)) })
            }}
            · {{ t("campaign-invitations.mine.until", { date: date(invitation.expiresAt, "date") }) }}
          </p>
        </div>
        <div class="flex gap-2">
          <BaseButton
            variant="primary"
            size="sm"
            icon="ui-check"
            :disabled="busy !== null"
            @click="accept(invitation)"
          >
            {{ t("campaign-invitations.mine.accept") }}
          </BaseButton>
          <BaseButton
            size="sm"
            :disabled="busy !== null"
            @click="decline(invitation)"
          >
            {{ t("campaign-invitations.mine.decline") }}
          </BaseButton>
        </div>
      </li>
    </ul>
    <SkeletonSwitch
      v-if="invitations.isPending.value"
      loading
    >
      <template #skeleton>
        <ListSkeleton
          :rows="1"
          no-avatar
          no-chip
        />
      </template>
    </SkeletonSwitch>
    <p
      v-if="!list.length && invitations.isSuccess.value"
      class="text-ink-2"
    >
      {{ t("campaign-invitations.mine.none") }}
    </p>
    <InfoNote
      v-if="notice"
      tone="info"
      announce
      :class="list.length && 'mt-3'"
    >
      {{ notice }}
    </InfoNote>
    <InfoNote
      v-if="failure"
      tone="danger"
      announce
      class="mt-3"
    >
      {{ failure }}
    </InfoNote>
  </SectionCard>
</template>
