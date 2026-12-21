<script setup lang="ts">
/** A quick note while playing: title and text, for game master and editors or, for a player, for oneself. Everything else in its editor. */
import { useQueryClient } from "@tanstack/vue-query";
import { ref } from "vue";

import BaseButton from "@/components/base/BaseButton.vue";
import FormField from "@/components/base/FormField.vue";
import TextArea from "@/components/base/TextArea.vue";
import TextInput from "@/components/base/TextInput.vue";
import ModalDialog from "@/components/content/ModalDialog.vue";
import InfoNote from "@/components/page/InfoNote.vue";
import { errorMessageKey } from "@/core/api/errors";
import { campaignKey } from "@/core/api/queryClient";
import { useAppI18n } from "@/core/i18n";
import { useToast } from "@/core/ui/toast";
import { createNote } from "@/modules/notes/api";

const props = withDefaults(defineProps<{ campaignId: string; visibility?: "GM_ONLY" | "PRIVATE" }>(), { visibility: "GM_ONLY" });
const emit = defineEmits<{ close: [] }>();

const { t } = useAppI18n();
const toast = useToast();
const queryClient = useQueryClient();
const name = ref<string | number | null>("");
const text = ref("");
const missing = ref(false);
const busy = ref(false);
const failure = ref("");

async function save(): Promise<void> {
  const title = String(name.value ?? "").trim();
  missing.value = !title;
  if (!title || busy.value) return;
  busy.value = true;
  failure.value = "";
  try {
    await createNote(props.campaignId, { name: title, content: text.value, visibility: props.visibility });
    await queryClient.invalidateQueries({ queryKey: campaignKey(props.campaignId, "notes") });
    toast.show(t("game-table.notes.saved", { name: title }));
    emit("close");
  } catch (error) {
    failure.value = t(errorMessageKey(error));
  } finally {
    busy.value = false;
  }
}
</script>

<template>
  <ModalDialog
    :model-value="true"
    :title="t('game-table.notes.create')"
    :busy="busy"
    width="560px"
    @update:model-value="emit('close')"
  >
    <form
      id="table-quick-note"
      class="grid gap-4"
      novalidate
      @submit.prevent="save"
    >
      <FormField
        v-slot="{ id }"
        :label="t('game-table.notes.name')"
        :error="missing ? t('game-table.notes.nameMissing') : undefined"
        required
      >
        <TextInput
          :id="id"
          v-model="name"
          autofocus
          :invalid="missing"
          maxlength="200"
        />
      </FormField>
      <FormField
        v-slot="{ id }"
        :label="t('game-table.notes.text')"
        :hint="visibility === 'PRIVATE' ? t('game-table.notes.hintPrivate') : t('game-table.notes.hint')"
      >
        <TextArea
          :id="id"
          v-model="text"
          :rows="6"
        />
      </FormField>
      <InfoNote
        v-if="failure"
        tone="danger"
        announce
      >
        {{ failure }}
      </InfoNote>
    </form>
    <template #footer>
      <BaseButton
        :disabled="busy"
        @click="emit('close')"
      >
        {{ t("common.actions.cancel") }}
      </BaseButton>
      <BaseButton
        variant="primary"
        type="submit"
        form="table-quick-note"
        :loading="busy"
      >
        {{ t("game-table.notes.save") }}
      </BaseButton>
    </template>
  </ModalDialog>
</template>
