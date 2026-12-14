<script setup lang="ts">
/**
 * "Nächste Session" on the campaign's overview (game master and player view alike): the next session
 * that isn't called off, with day, time, place and the participants' answers; a player who is
 * invited answers right here. Players see only sessions they are invited to (the server's rule).
 * With `all` (the player view) it is "Geplante Sessions": every session ahead, each answered alike.
 */
import { toRefSegment } from "@dnd/contracts";
import { computed } from "vue";
import { useRoute } from "vue-router";

import Badge from "@/components/base/Badge.vue";
import BaseButton from "@/components/base/BaseButton.vue";
import Icon from "@/components/base/Icon.vue";
import SkeletonSwitch from "@/components/base/SkeletonSwitch.vue";
import ListSkeleton from "@/components/data/ListSkeleton.vue";
import InfoNote from "@/components/page/InfoNote.vue";
import SectionCard from "@/components/page/SectionCard.vue";
import { errorMessageKey } from "@/core/api/errors";
import { useMe } from "@/core/auth/session";
import { useCurrentCampaign } from "@/core/campaign/campaign";
import { useCampaignQuery } from "@/core/campaign/campaignQuery";
import { useAppI18n } from "@/core/i18n";

import { useSessionActions } from "../actions";
import type { SessionListItem } from "../api";
import { useSessionFormat } from "../format";
import { ANSWER_LOOK, answerCounts, canAnswer, isUpcoming, STATE_LOOK } from "../model";
import { useParticipantNames } from "../participants";
import { sessionsQuery } from "../queries";
import SessionAnswerButtons from "./SessionAnswerButtons.vue";
import SessionDateSheet from "./SessionDateSheet.vue";

const props = defineProps<{
  campaignId: string;
  /** Game master and editors in a writable campaign: "Session planen" when none is ahead. */
  canPlan?: boolean;
  /** Every session ahead instead of the next one only. */
  all?: boolean;
}>();

// i18n-dynamic: sessions.states.*, sessions.answer.*
const { t } = useAppI18n();
const route = useRoute();
const me = useMe();
const { campaign } = useCurrentCampaign();
const format = useSessionFormat();
const actions = useSessionActions(() => props.campaignId);
const names = useParticipantNames(() => props.campaignId);
const sessions = useCampaignQuery(() => props.campaignId, (id) => sessionsQuery(id));

/** The sessions ahead, soonest first; one that started meanwhile counts as ahead until the page loads again. */
const shown = computed(() => {
  const ahead = (sessions.data.value ?? [])
    .filter((session) => session.state !== "CANCELLED" && session.state !== "PLAYED" && isUpcoming(session))
    .sort((a, b) => a.startsAt.localeCompare(b.startsAt));
  return props.all ? ahead : ahead.slice(0, 1);
});
const answersOf = (session: SessionListItem) =>
  session.participantIds.map((userId) => ({
    userId,
    response: session.answers.find((answer) => answer.userId === userId)?.response ?? null,
  }));

const player = computed(() => route.meta.area === "player");
const params = computed(() => ({ campaign: route.params.campaign as string }));
const listRoute = computed(() => ({ name: player.value ? "player-sessions" : "campaign-sessions", params: params.value }));
const viewRoute = (sessionId: string) => ({
  name: player.value ? "player-sessions-session" : "campaign-sessions-session",
  params: { ...params.value, session: toRefSegment(sessionId) },
});
</script>

<template>
  <SectionCard
    :title="all ? t('sessions.next.titleAll') : t('sessions.next.title')"
    icon="nav-sessions"
  >
    <template #header-actions>
      <BaseButton
        variant="ghost"
        size="sm"
        :to="listRoute"
      >
        {{ t("sessions.next.all") }}
      </BaseButton>
    </template>
    <SkeletonSwitch
      v-if="sessions.isPending.value"
      loading
    >
      <template #skeleton>
        <ListSkeleton
          :rows="1"
          no-chip
        />
      </template>
    </SkeletonSwitch>
    <InfoNote
      v-else-if="sessions.isError.value"
      tone="danger"
    >
      {{ t(errorMessageKey(sessions.error.value)) }}
    </InfoNote>
    <div
      v-else-if="!shown.length"
      class="flex flex-wrap items-center justify-between gap-3"
    >
      <p class="text-ink-2">
        {{ player ? t("sessions.next.emptyPlayer") : t("sessions.next.empty") }}
      </p>
      <BaseButton
        v-if="canPlan && !player"
        size="sm"
        icon="aktion-hinzufuegen"
        :to="{ name: 'campaign-sessions-new', params }"
      >
        {{ t("sessions.next.plan") }}
      </BaseButton>
    </div>
    <ul
      v-else
      class="flex flex-col divide-y divide-line"
    >
      <li
        v-for="next in shown"
        :key="next.id"
        class="flex items-start gap-4 py-4 first:pt-0 last:pb-0"
      >
        <SessionDateSheet
          :starts-at="next.startsAt"
          :highlight="next.state === 'INVITED'"
        />
        <div class="flex min-w-0 flex-1 flex-col gap-2">
          <div class="flex flex-wrap items-center gap-2">
            <span class="eyebrow text-gold">{{ format.label(next) }}</span>
            <Badge
              v-if="next.state !== 'INVITED'"
              :tone="STATE_LOOK[next.state].tone"
              :icon="STATE_LOOK[next.state].icon"
            >
              {{ t(`sessions.states.${next.state}`) }}
            </Badge>
          </div>
          <RouterLink
            :to="viewRoute(next.id)"
            class="font-heading text-[1.125rem] font-bold text-heading hover:underline"
          >
            {{ next.name }}
          </RouterLink>
          <p class="flex flex-wrap gap-x-4 gap-y-1 text-[0.9375rem] text-ink-2">
            <span class="num inline-flex items-center gap-1.5"><Icon
              name="ui-clock"
              :size="16"
            />{{ format.when(next) }}</span>
            <span class="inline-flex items-center gap-1.5"><Icon
              :name="next.mode === 'ONLINE' ? 'ui-globe' : 'ui-pin'"
              :size="16"
            />{{ format.where(next) }}</span>
          </p>
          <div
            v-if="next.state === 'INVITED' && next.participantIds.length"
            class="flex flex-wrap gap-1.5"
            :aria-label="t('sessions.counts', answerCounts(next))"
          >
            <Badge
              v-for="entry in answersOf(next)"
              :key="entry.userId"
              :tone="ANSWER_LOOK[entry.response ?? 'OPEN'].tone"
              :icon="ANSWER_LOOK[entry.response ?? 'OPEN'].icon"
            >
              {{ names.nameOf(entry.userId) }}<span class="sr-only">: {{ t(`sessions.answer.${entry.response ?? "OPEN"}`) }}</span>
            </Badge>
          </div>
          <SessionAnswerButtons
            v-if="canAnswer(next, me.data.value?.id ?? null, !!campaign?.readOnly)"
            :current="next.ownResponse"
            :busy="actions.busy.value"
            @answer="(response) => actions.answer(next, response)"
          />
        </div>
      </li>
    </ul>
  </SectionCard>
</template>
