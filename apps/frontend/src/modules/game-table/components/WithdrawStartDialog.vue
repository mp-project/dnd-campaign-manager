<script setup lang="ts">
/** Asks before a start is taken back: the session is planned again, what was played stays. */
import { useQueryClient } from "@tanstack/vue-query";

import BaseButton from "@/components/base/BaseButton.vue";
import ModalDialog from "@/components/content/ModalDialog.vue";
import { campaignKey } from "@/core/api/queryClient";
import { useAppI18n } from "@/core/i18n";

import { useGameTableActions } from "../actions";
import { withdrawStart } from "../api";

const props = defineProps<{ campaignId: string }>();
const emit = defineEmits<{ close: [] }>();

const { t } = useAppI18n();
const queryClient = useQueryClient();
const actions = useGameTableActions(() => props.campaignId);

async function withdraw(): Promise<void> {
  if (!(await actions.run(withdrawStart))) return;
  void queryClient.invalidateQueries({ queryKey: campaignKey(props.campaignId, "sessions") });
  emit("close");
}
</script>

<template>
  <ModalDialog
    :model-value="true"
    :title="t('game-table.withdraw.title')"
    :busy="actions.busy.value"
    @update:model-value="emit('close')"
  >
    <p>{{ t("game-table.withdraw.text") }}</p>
    <template #footer>
      <BaseButton
        :disabled="actions.busy.value"
        @click="emit('close')"
      >
        {{ t("common.actions.cancel") }}
      </BaseButton>
      <BaseButton
        variant="danger"
        icon="aktion-zurueck"
        :loading="actions.busy.value"
        @click="withdraw"
      >
        {{ t("game-table.run.withdraw") }}
      </BaseButton>
    </template>
  </ModalDialog>
</template>
