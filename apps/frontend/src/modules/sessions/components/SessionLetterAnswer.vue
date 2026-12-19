<script setup lang="ts">
/** Answering a session in the inbox's row while that is possible; once answered the answer shows. */
import Badge from "@/components/base/Badge.vue";
import { useAppI18n } from "@/core/i18n";
import type { LetterSubject } from "@/core/letters";

import type { SessionAnswer } from "../api";
import { useLetterSession } from "../letter";
import { ANSWER_LOOK } from "../model";
import SessionAnswerButtons from "./SessionAnswerButtons.vue";

const props = defineProps<{ letter: LetterSubject }>();
const emit = defineEmits<{ done: [] }>();

// i18n-dynamic: sessions.answer.*
const { t } = useAppI18n();
const { session, answerable, actions } = useLetterSession(() => props.letter);

async function answer(response: SessionAnswer): Promise<void> {
  if (!session.value) return;
  await actions.answer(session.value, response);
  emit("done");
}
</script>

<template>
  <div v-if="session && answerable">
    <Badge
      v-if="session.ownResponse"
      :tone="ANSWER_LOOK[session.ownResponse].tone"
      :icon="ANSWER_LOOK[session.ownResponse].icon"
    >
      {{ t(`sessions.answer.${session.ownResponse}`) }}
    </Badge>
    <SessionAnswerButtons
      v-else
      :current="null"
      size="sm"
      :busy="actions.busy.value"
      @answer="answer"
    />
  </div>
</template>
