<script setup lang="ts">
/**
 * The session a letter is about (shown below the text of the session letters): for a new date the old
 * and the new day, then day, time, length and place as they are now, the game master's message, the
 * reader's answer with the buttons to give or change it while that is still possible, what the
 * others answered, and the way to the session. A session the reader no longer reads (taken off the
 * list of participants) is named as such. Emits `done` when the letter can close.
 */
import { toRefSegment } from "@dnd/contracts";
import { computed } from "vue";

import Badge from "@/components/base/Badge.vue";
import BaseButton from "@/components/base/BaseButton.vue";
import Icon from "@/components/base/Icon.vue";
import Skeleton from "@/components/base/Skeleton.vue";
import SkeletonSwitch from "@/components/base/SkeletonSwitch.vue";
import LinkedPlainText from "@/components/content/LinkedPlainText.vue";
import InfoNote from "@/components/page/InfoNote.vue";
import { useMe } from "@/core/auth/session";
import { campaignHomePath } from "@/core/campaign/campaign";
import { useAppI18n } from "@/core/i18n";
import { useFormat } from "@/core/i18n/format";
import type { LetterSubject } from "@/core/letters";

import { useSessionFormat } from "../format";
import { useLetterSession } from "../letter";
import { ANSWER_LOOK, answersOf, hoursAndMinutes, STATE_LOOK } from "../model";
import { useParticipantNames } from "../participants";
import SessionAnswerButtons from "./SessionAnswerButtons.vue";
import SessionDateSheet from "./SessionDateSheet.vue";

const props = defineProps<{ letter: LetterSubject }>();
const emit = defineEmits<{ done: [] }>();

// i18n-dynamic: sessions.states.*, sessions.answer.*
const { t } = useAppI18n();
const { date, relative } = useFormat();
const format = useSessionFormat();
const me = useMe();
const { query, session, campaign, campaignId, answerable, actions } = useLetterSession(() => props.letter);
const names = useParticipantNames(() => campaignId.value || null);
const others = computed(() => (session.value ? answersOf(session.value).filter((entry) => entry.userId !== me.data.value?.id) : []));
const movedFrom = computed(() => {
  const before = props.letter.params.previousStartsAt;
  return typeof before === "string" && before !== props.letter.params.startsAt ? before : null;
});
const duration = computed(() => {
  if (!session.value?.endsAt) return "";
  const total = Math.round((new Date(session.value.endsAt).getTime() - new Date(session.value.startsAt).getTime()) / 60_000);
  const { hours, minutes } = hoursAndMinutes(total);
  return minutes ? t("sessions.letter.hoursMinutes", { hours, minutes }) : t("sessions.letter.hours", hours, { count: hours });
});
const link = computed(() =>
  campaign.value && session.value
    ? `${campaignHomePath(campaign.value)}/sessions/${toRefSegment(session.value.id)}`
    : null,
);
</script>

<template>
  <div>
    <SkeletonSwitch
      v-if="query.isPending.value && !!letter.subjectId"
      loading
    >
      <template #skeleton>
        <div class="flex flex-col gap-3 rounded-control bg-parchment-sunk p-3">
          <Skeleton :lines="2" />
          <Skeleton
            shape="chip"
            width="12rem"
          />
        </div>
      </template>
    </SkeletonSwitch>
    <div
      v-else-if="session"
      class="grid gap-5"
    >
      <div
        v-if="movedFrom"
        class="flex flex-wrap items-center gap-3 rounded-control border border-gold/50 p-4"
      >
        <SessionDateSheet
          :starts-at="movedFrom"
          struck
        />
        <Icon
          name="aktion-weiter"
          :size="22"
        />
        <SessionDateSheet
          :starts-at="String(letter.params.startsAt)"
          highlight
        />
        <p class="min-w-48 flex-1">
          {{ t("sessions.letter.moved", { from: date(movedFrom, "dateTime"), to: date(String(letter.params.startsAt), "dateTime") }) }}
          <span
            v-if="letter.params.responsesReset"
            class="block text-[0.9375rem] text-ink-2"
          >{{ t("sessions.letter.answerAgain") }}</span>
        </p>
      </div>
      <div class="grid gap-3 rounded-control bg-parchment-sunk p-4">
        <div class="flex flex-wrap items-center gap-2">
          <h4 class="font-heading text-[1.1875rem] font-bold text-heading">
            {{ format.label(session) }} · {{ session.name }}
          </h4>
          <Badge
            :tone="STATE_LOOK[session.state].tone"
            :icon="STATE_LOOK[session.state].icon"
          >
            {{ t(`sessions.states.${session.state}`) }}
          </Badge>
        </div>
        <p
          v-if="session.summary"
          class="font-heading italic"
        >
          {{ session.summary }}
        </p>
        <dl class="grid gap-x-6 gap-y-3 @lg:grid-cols-2">
          <div>
            <dt class="meta">
              {{ t("sessions.letter.when") }}
            </dt>
            <dd class="num font-semibold">
              {{ format.when(session) }}
              <span
                v-if="duration"
                class="block text-[0.9375rem] font-normal text-ink-2"
              >{{ duration }}</span>
            </dd>
          </div>
          <div>
            <dt class="meta">
              {{ t("sessions.letter.where") }}
            </dt>
            <dd class="font-semibold wrap-break-word">
              <LinkedPlainText :text="format.where(session)" />
            </dd>
          </div>
          <div v-if="session.replyBy && session.state === 'INVITED'">
            <dt class="meta">
              {{ t("sessions.letter.replyBy") }}
            </dt>
            <dd class="num font-semibold">
              {{ date(session.replyBy, "dateTime") }}
              <span class="block text-[0.9375rem] font-normal text-ink-2">{{ relative(session.replyBy) }}</span>
            </dd>
          </div>
        </dl>
      </div>
      <figure v-if="session.invitationMessage && session.state === 'INVITED'">
        <figcaption class="dialog-heading mb-2 font-bold">
          {{ t("sessions.letter.message") }}
        </figcaption>
        <blockquote class="border-l-2 border-gold pl-4 text-[1.0625rem] whitespace-pre-line italic">
          {{ session.invitationMessage }}
        </blockquote>
      </figure>
      <div
        v-if="answerable"
        class="grid gap-2"
      >
        <p class="dialog-heading font-bold">
          {{ session.ownResponse ? t("sessions.dialog.yourAnswer", { answer: t(`sessions.answer.${session.ownResponse}`) }) : t("sessions.dialog.askAnswer") }}
        </p>
        <SessionAnswerButtons
          :current="session.ownResponse"
          :busy="actions.busy.value"
          @answer="(response) => actions.answer(session!, response)"
        />
      </div>
      <section v-if="session.state === 'INVITED' && others.length">
        <h4 class="dialog-heading mb-2">
          {{ t("sessions.letter.group") }}
        </h4>
        <ul class="flex flex-wrap gap-2">
          <li
            v-for="entry in others"
            :key="entry.userId"
          >
            <Badge
              :tone="ANSWER_LOOK[entry.response ?? 'OPEN'].tone"
              :icon="ANSWER_LOOK[entry.response ?? 'OPEN'].icon"
            >
              {{ t("sessions.letter.memberAnswer", { name: names.nameOf(entry.userId), answer: t(`sessions.answer.${entry.response ?? "OPEN"}`) }) }}
            </Badge>
          </li>
        </ul>
      </section>
      <div class="flex flex-wrap gap-2">
        <BaseButton
          v-if="link"
          icon="aktion-weiter"
          :to="link"
          @click="emit('done')"
        >
          {{ t("sessions.letter.open") }}
        </BaseButton>
        <BaseButton
          v-if="session.state !== 'CANCELLED'"
          icon="ui-calendar"
          @click="actions.download(session)"
        >
          {{ t("sessions.actions.calendar") }}
        </BaseButton>
      </div>
    </div>
    <InfoNote v-else>
      {{ t("sessions.letter.gone") }}
    </InfoNote>
  </div>
</template>
