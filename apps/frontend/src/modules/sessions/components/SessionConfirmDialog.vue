<script setup lang="ts">
/**
 * Asks before the steps that tell people or can't be taken back: sending the invitation (with an
 * optional text for it), calling the session off, archiving it. Works on `useSessionActions`.
 */
import { computed } from "vue";

import BaseButton from "@/components/base/BaseButton.vue";
import FormField from "@/components/base/FormField.vue";
import TextArea from "@/components/base/TextArea.vue";
import ModalDialog from "@/components/content/ModalDialog.vue";
import { useAppI18n } from "@/core/i18n";

import type { SessionActions } from "../actions";

const props = defineProps<{ actions: SessionActions }>();

// i18n-dynamic: sessions.confirm.*
const { t } = useAppI18n();
const open = computed({
  get: () => props.actions.asking.value !== null,
  set: (value) => {
    if (!value) props.actions.dismiss();
  },
});
const question = computed(() => props.actions.asking.value?.question ?? "invite");
const session = computed(() => props.actions.asking.value?.session ?? null);
const told = computed(() => session.value?.state === "INVITED");
const message = computed({
  get: () => props.actions.message.value,
  set: (value: string) => props.actions.setMessage(value),
});
</script>

<template>
  <ModalDialog
    v-model="open"
    :title="t(`sessions.confirm.${question}.title`)"
    :busy="actions.busy.value"
  >
    <template v-if="session">
      <p v-if="question === 'invite'">
        {{ t("sessions.confirm.invite.text", { name: session.name, count: session.participantIds.length }) }}
      </p>
      <p v-else-if="question === 'cancel'">
        {{ t(told ? "sessions.confirm.cancel.textTold" : "sessions.confirm.cancel.text", { name: session.name }) }}
      </p>
      <p v-else>
        {{ t("sessions.confirm.archive.text", { name: session.name }) }}
      </p>
      <FormField
        v-if="question === 'invite'"
        :label="t('sessions.confirm.invite.message')"
        :hint="t('sessions.confirm.invite.messageHint')"
        class="mt-4"
      >
        <template #default="{ id, describedby }">
          <TextArea
            :id="id"
            v-model="message"
            :rows="3"
            :aria-describedby="describedby"
          />
        </template>
      </FormField>
    </template>
    <template #footer>
      <BaseButton
        :disabled="actions.busy.value"
        @click="open = false"
      >
        {{ t("common.actions.cancel") }}
      </BaseButton>
      <BaseButton
        :variant="question === 'invite' ? 'primary' : 'danger'"
        :icon="question === 'invite' ? 'ui-mail' : question === 'cancel' ? 'aktion-schliessen' : 'orig-truhe'"
        :loading="actions.busy.value"
        @click="actions.confirm"
      >
        {{ t(`sessions.confirm.${question}.confirm`) }}
      </BaseButton>
    </template>
  </ModalDialog>
</template>
