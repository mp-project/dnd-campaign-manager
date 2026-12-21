<script setup lang="ts">
/**
 * The dashboard's next sessions across the account's campaigns (soonest first, at most four): the
 * date as a calendar sheet, name, campaign and time. Participants answer right here; game master
 * and editors see how many answered (a draft says it isn't sent yet). Each opens its session.
 */
import { toRefSegment } from "@dnd/contracts";
import { useMutation, useQuery, useQueryClient } from "@tanstack/vue-query";
import { computed } from "vue";

import Badge from "@/components/base/Badge.vue";
import Skeleton from "@/components/base/Skeleton.vue";
import SkeletonSwitch from "@/components/base/SkeletonSwitch.vue";
import SectionCard from "@/components/page/SectionCard.vue";
import { campaignKey, meKey } from "@/core/api/queryClient";
import { useAppI18n } from "@/core/i18n";
import { useFormat } from "@/core/i18n/format";
import { useToast } from "@/core/ui/toast";

import { answerSession, type SessionAnswer, type UpcomingSession } from "../api";
import { useSessionErrorText } from "../errors";
import { mySessionsQuery } from "../queries";
import { isUpcoming, STATE_LOOK } from "../model";
import SessionAnswerButtons from "./SessionAnswerButtons.vue";
import SessionDateSheet from "./SessionDateSheet.vue";

const SHOWN = 4;

const { t } = useAppI18n();
const format = useFormat();
const toast = useToast();
const queryClient = useQueryClient();
const errorText = useSessionErrorText();

const sessions = useQuery(mySessionsQuery);
const shown = computed(() => (sessions.data.value?.upcoming ?? []).slice(0, SHOWN));

const answer = useMutation({
  mutationFn: ({ session, response }: { session: UpcomingSession; response: SessionAnswer }) =>
    answerSession(session.campaign.id, session.id, response),
  onSuccess: async (_answer, { session, response }) => {
    // i18n-dynamic: sessions.toast.answered.*
    toast.show(t(`sessions.toast.answered.${response}`, { number: session.number }));
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: meKey("sessions") }),
      queryClient.invalidateQueries({ queryKey: campaignKey(session.campaign.id, "sessions") }),
    ]);
  },
  onError: (error) => toast.show(errorText(error), { tone: "danger" }),
});

function routeOf(session: UpcomingSession) {
  return {
    name: session.manages ? "campaign-sessions-session" : "player-sessions-session",
    params: { campaign: toRefSegment(session.campaign.id, session.campaign.slug), session: toRefSegment(session.id) },
  };
}
</script>

<template>
  <SectionCard
    :title="t('sessions.dashboard.title')"
    icon="nav-sessions"
  >
    <SkeletonSwitch :loading="sessions.isPending.value">
      <template #skeleton>
        <div class="flex flex-col gap-3">
          <Skeleton
            v-for="index in 2"
            :key="index"
            shape="block"
            class="h-16"
          />
        </div>
      </template>
      <p
        v-if="shown.length === 0"
        class="text-ink-2"
      >
        {{ t("sessions.dashboard.none") }}
      </p>
      <ul
        v-else
        class="flex flex-col divide-y divide-line"
      >
        <li
          v-for="(session, index) in shown"
          :key="session.id"
          class="flex flex-col gap-2.5 py-3 first:pt-0 last:pb-0"
        >
          <div class="flex gap-3">
            <SessionDateSheet
              :starts-at="session.startsAt"
              :highlight="index === 0"
            />
            <div class="min-w-0 flex-1">
              <RouterLink
                :to="routeOf(session)"
                class="name-link block truncate text-[1.0625rem] hover:underline"
              >
                {{ session.name }}
              </RouterLink>
              <p class="truncate text-[0.9375rem] text-ink-2">
                {{ session.campaign.name }}
              </p>
              <p class="meta">
                {{ format.date(session.startsAt, "time") }}<template v-if="session.place">
                  · {{ session.place }}
                </template>
              </p>
            </div>
          </div>
          <SessionAnswerButtons
            v-if="session.isParticipant && session.state === 'INVITED' && isUpcoming(session)"
            :current="session.ownResponse"
            :busy="answer.isPending.value"
            size="sm"
            @answer="answer.mutate({ session, response: $event })"
          />
          <p v-else-if="session.state === 'RUNNING'">
            <Badge
              :tone="STATE_LOOK.RUNNING.tone"
              :icon="STATE_LOOK.RUNNING.icon"
            >
              {{ t("sessions.states.RUNNING") }}
            </Badge>
          </p>
          <p
            v-else-if="session.manages"
            class="flex flex-wrap items-center gap-1.5 text-[0.9375rem] text-ink-2"
          >
            <Badge
              v-if="session.state === 'DRAFT'"
              tone="outline"
            >
              {{ t("sessions.dashboard.draft") }}
            </Badge>
            <span v-else>{{ t("sessions.dashboard.answers", { yes: session.answers.yes, open: session.answers.open }) }}</span>
          </p>
        </li>
      </ul>
    </SkeletonSwitch>
  </SectionCard>
</template>
