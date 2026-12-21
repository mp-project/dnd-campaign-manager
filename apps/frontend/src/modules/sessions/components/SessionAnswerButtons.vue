<script setup lang="ts">
/**
 * The participant's own answer: yes, maybe, no as one choice (the chosen one marked); answering
 * again changes it. Used in the list, the session's view and its letters.
 */
import BaseButton from "@/components/base/BaseButton.vue";
import { useAppI18n } from "@/core/i18n";

import type { SessionAnswer } from "../api";
import { ANSWER_LOOK, SESSION_ANSWERS } from "../model";

withDefaults(defineProps<{ current: SessionAnswer | null; busy?: boolean; size?: "sm" | "md" }>(), { busy: false, size: "md" });
const emit = defineEmits<{ answer: [response: SessionAnswer] }>();

// i18n-dynamic: sessions.answer.*
const { t } = useAppI18n();
</script>

<template>
  <div
    class="flex flex-wrap gap-2"
    role="group"
    :aria-label="t('sessions.answer.label')"
  >
    <BaseButton
      v-for="response in SESSION_ANSWERS"
      :key="response"
      :size="size"
      :variant="current === response ? 'primary' : 'secondary'"
      :icon="ANSWER_LOOK[response].icon"
      :aria-pressed="current === response"
      :disabled="busy"
      @click="emit('answer', response)"
    >
      {{ t(`sessions.answer.${response}`) }}
    </BaseButton>
  </div>
</template>
