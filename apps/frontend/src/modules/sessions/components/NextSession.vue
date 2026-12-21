<script setup lang="ts">
/**
 * "Nächste Session" on the campaign's overview (game master and player view alike): the next session
 * that isn't called off, with day, time, place and the participants' answers; a player who is
 * invited answers right here. Players see only sessions they are invited to (the server's rule).
 * Game master and editors start the session here once its evening has come, and reach the game table
 * while it runs (`SessionRunBar`). With `all` (the player view) it is "Geplante Sessions": every session ahead, each answered alike.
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

import SessionRunBar from "@/modules/game-table/components/SessionRunBar.vue";
import SessionStartDialog from "@/modules/game-table/components/SessionStartDialog.vue";

import { useSessionActions } from "../actions";
import type { SessionListItem } from "../api";
import { useSessionFormat } from "../format";
import { aheadOf, ANSWER_LOOK, answerCounts, canAnswer, STATE_LOOK } from "../model";
import { useParticipantNames } from "../participants";
import { sessionsQuery } from "../queries";
import SessionAnswerButtons from "./SessionAnswerButtons.vue";
import SessionCloseDialog from "./SessionCloseDialog.vue";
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

/** The running session and those still to be played, soonest first. */
const shown = computed(() => {
  const ahead = aheadOf(sessions.data.value ?? []);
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
          :highlight="next.state === 'INVITED' || next.state === 'RUNNING'"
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
          <SessionRunBar
            v-if="canPlan && !player && next.view === 'FULL'"
            :campaign-id="campaignId"
            :session="next"
            @start="actions.starting.value = next"
            @end="actions.closing.value = next"
          />
        </div>
      </li>
    </ul>
    <SessionStartDialog
      v-if="actions.starting.value"
      :campaign-id="campaignId"
      :session="actions.starting.value"
      @close="actions.starting.value = null"
    />
    <SessionCloseDialog
      v-if="actions.closing.value"
      :campaign-id="campaignId"
      :session="actions.closing.value"
      @close="actions.closing.value = null"
    />
  </SectionCard>
</template>
