<script setup lang="ts">
/**
 * The session a letter is about (the letter dialog shows it for the session letters): day, time and
 * place as they are now, the reader's answer with the buttons to give or change it while that is
 * still possible, and the way to the session. A session the reader no longer reads (taken off the
 * list of participants) is named as such. Emits `done` when the letter can close.
 */
import { toRefSegment } from "@dnd/contracts";
import { useQuery } from "@tanstack/vue-query";
import { computed } from "vue";

import Badge from "@/components/base/Badge.vue";
import BaseButton from "@/components/base/BaseButton.vue";
import Skeleton from "@/components/base/Skeleton.vue";
import SkeletonSwitch from "@/components/base/SkeletonSwitch.vue";
import InfoNote from "@/components/page/InfoNote.vue";
import { useMe } from "@/core/auth/session";
import { campaignHomePath, useMyCampaigns } from "@/core/campaign/campaign";
import { useAppI18n } from "@/core/i18n";
import type { LetterSubject } from "@/core/letters";

import { useSessionActions } from "../actions";
import { useSessionFormat } from "../format";
import { canAnswer, STATE_LOOK } from "../model";
import { sessionQuery } from "../queries";
import SessionAnswerButtons from "./SessionAnswerButtons.vue";

const props = defineProps<{ letter: LetterSubject }>();
const emit = defineEmits<{ done: [] }>();

// i18n-dynamic: sessions.states.*
const { t } = useAppI18n();
const format = useSessionFormat();
const me = useMe();
const campaigns = useMyCampaigns();
const campaignId = computed(() => props.letter.campaignId ?? "");
const actions = useSessionActions(() => campaignId.value || null);
// Loaded before the letter showed (`prepare` of its kind), so the cache is newer than the letter.
const query = useQuery(
  computed(() => ({ ...sessionQuery(campaignId.value, props.letter.subjectId ?? ""), enabled: !!campaignId.value && !!props.letter.subjectId })),
);
const session = computed(() => query.data.value ?? null);
const campaign = computed(() => campaigns.data.value?.data.find((entry) => entry.id === campaignId.value) ?? null);
const answerable = computed(() => !!session.value && canAnswer(session.value, me.data.value?.id ?? null, !!campaign.value?.readOnly));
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
      class="grid gap-3 rounded-control bg-parchment-sunk p-3"
    >
      <div class="flex flex-wrap items-center gap-2">
        <p class="font-heading text-[1.0625rem] font-bold text-heading">
          {{ format.label(session) }} · {{ session.name }}
        </p>
        <Badge
          :tone="STATE_LOOK[session.state].tone"
          :icon="STATE_LOOK[session.state].icon"
        >
          {{ t(`sessions.states.${session.state}`) }}
        </Badge>
      </div>
      <p class="meta num">
        {{ format.when(session) }} · {{ format.where(session) }}
      </p>
      <blockquote
        v-if="session.invitationMessage && session.state === 'INVITED'"
        class="whitespace-pre-line border-l-2 border-gold pl-3 italic"
      >
        {{ session.invitationMessage }}
      </blockquote>
      <template v-if="answerable">
        <p class="text-[0.9375rem]">
          {{ session.ownResponse ? t("sessions.dialog.yourAnswer", { answer: t(`sessions.answer.${session.ownResponse}`) }) : t("sessions.dialog.askAnswer") }}
        </p>
        <SessionAnswerButtons
          :current="session.ownResponse"
          :busy="actions.busy.value"
          @answer="(response) => actions.answer(session!, response)"
        />
      </template>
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
