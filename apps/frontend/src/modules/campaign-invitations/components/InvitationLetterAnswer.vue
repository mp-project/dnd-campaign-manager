<script setup lang="ts">
/** Accept or decline in the inbox's row while the invitation is open; accepting opens the campaign. */
import { useQuery } from "@tanstack/vue-query";
import { computed } from "vue";

import BaseButton from "@/components/base/BaseButton.vue";
import InfoNote from "@/components/page/InfoNote.vue";
import { useAppI18n } from "@/core/i18n";
import type { LetterSubject } from "@/core/letters";

import { useAnswerInvitation } from "../answer";
import { myInvitationsQuery } from "../queries";

const props = defineProps<{ letter: LetterSubject }>();
const emit = defineEmits<{ done: [] }>();

const { t } = useAppI18n();
const invitations = useQuery(myInvitationsQuery);
const { busy, failure, accept, decline } = useAnswerInvitation();
const invitationId = computed(() => invitations.data.value?.data.find((entry) => entry.invitationId === props.letter.subjectId)?.invitationId ?? null);

async function answer(action: (id: string) => Promise<boolean>): Promise<void> {
  if (invitationId.value && (await action(invitationId.value))) emit("done");
}
</script>

<template>
  <div v-if="invitationId || failure">
    <div
      v-if="invitationId"
      class="flex flex-wrap gap-2"
    >
      <BaseButton
        variant="primary"
        size="sm"
        icon="ui-check"
        :disabled="busy !== null"
        @click="answer(accept)"
      >
        {{ t("campaign-invitations.mine.accept") }}
      </BaseButton>
      <BaseButton
        size="sm"
        :disabled="busy !== null"
        @click="answer(decline)"
      >
        {{ t("campaign-invitations.mine.decline") }}
      </BaseButton>
    </div>
    <InfoNote
      v-if="failure"
      tone="danger"
      announce
      class="mt-2"
    >
      {{ failure }}
    </InfoNote>
  </div>
</template>
