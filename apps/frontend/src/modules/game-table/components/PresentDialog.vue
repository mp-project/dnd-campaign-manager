<script setup lang="ts">
/** Who sits at the table, changed while the session runs (somebody comes later or leaves). */
import { ref } from "vue";

import BaseButton from "@/components/base/BaseButton.vue";
import ModalDialog from "@/components/content/ModalDialog.vue";
import { useAppI18n } from "@/core/i18n";

import { useGameTableActions } from "../actions";
import { changePresent } from "../api";
import PeopleChoice from "./PeopleChoice.vue";

const props = defineProps<{ campaignId: string; presentUserIds: string[] }>();
const emit = defineEmits<{ close: [] }>();

const { t } = useAppI18n();
const actions = useGameTableActions(() => props.campaignId);
const present = ref([...props.presentUserIds]);

async function save(): Promise<void> {
  if (await actions.run((id) => changePresent(id, present.value))) emit("close");
}
</script>

<template>
  <ModalDialog
    :model-value="true"
    :title="t('game-table.present.title')"
    :busy="actions.busy.value"
    @update:model-value="emit('close')"
  >
    <PeopleChoice
      v-model="present"
      :campaign-id="campaignId"
    />
    <template #footer>
      <BaseButton
        :disabled="actions.busy.value"
        @click="emit('close')"
      >
        {{ t("common.actions.cancel") }}
      </BaseButton>
      <BaseButton
        variant="primary"
        icon="aktion-speichern"
        :loading="actions.busy.value"
        @click="save"
      >
        {{ t("common.actions.save") }}
      </BaseButton>
    </template>
  </ModalDialog>
</template>
