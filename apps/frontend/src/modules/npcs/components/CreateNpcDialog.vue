<script setup lang="ts">
/**
 * The short person editor: a new person with name, role and a short description, created from
 * another editor (members of a faction: "Neue Person anlegen" below the person search) and taken
 * over there at once (`created` with its asset). It opens over that editor, which keeps its input;
 * the rest is written in the person's own editor. The person starts active and seen only by game
 * master and editors.
 */
import { useMutation, useQueryClient } from "@tanstack/vue-query";
import { computed, reactive, ref, watch } from "vue";

import BaseButton from "@/components/base/BaseButton.vue";
import FormField from "@/components/base/FormField.vue";
import SelectInput from "@/components/base/SelectInput.vue";
import TextInput from "@/components/base/TextInput.vue";
import ModalDialog from "@/components/content/ModalDialog.vue";
import InfoNote from "@/components/page/InfoNote.vue";
import { errorMessageKey } from "@/core/api/errors";
import { campaignKey } from "@/core/api/queryClient";
import { useAppI18n } from "@/core/i18n";
import { focusFirstInvalid } from "@/core/ui/focusInvalid";

import { createNpc, type CreateNpcBody, type NpcRole } from "../api";
import { NPC_ROLES } from "../model";

const NAME_MAX = 200;
const SUMMARY_MAX = 500;

const open = defineModel<boolean>({ required: true });
const props = defineProps<{ campaignId: string; /** The term typed into the search, as the name to start from. */ name?: string }>();
const emit = defineEmits<{ created: [person: { assetId: string; name: string }] }>();

const { t } = useAppI18n();
const queryClient = useQueryClient();
const formId = "create-npc";
const form = reactive({ name: "", role: "NEUTRAL" as NpcRole, summary: "" });
const errors = reactive<{ name?: string; summary?: string }>({});
const failure = ref("");
const busy = ref(false);

// i18n-dynamic: npcs.roles.*
const roleOptions = computed(() => NPC_ROLES.map((value) => ({ value, label: t(`npcs.roles.${value}`) })));

watch(
  open,
  (isOpen) => {
    if (!isOpen) return;
    Object.assign(form, { name: props.name?.trim() ?? "", role: "NEUTRAL", summary: "" });
    delete errors.name;
    delete errors.summary;
    failure.value = "";
  },
  { immediate: true },
);

const createMutation = useMutation({ mutationFn: (body: CreateNpcBody) => createNpc(props.campaignId, body) });

function check(): boolean {
  const name = form.name.trim();
  errors.name = name ? (name.length > NAME_MAX ? t("npcs.quickCreate.errors.tooLong", { max: NAME_MAX }) : undefined) : t("npcs.editor.errors.nameRequired");
  errors.summary = form.summary.trim().length > SUMMARY_MAX ? t("npcs.quickCreate.errors.tooLong", { max: SUMMARY_MAX }) : undefined;
  return !errors.name && !errors.summary;
}

async function save(event: Event): Promise<void> {
  if (busy.value) return;
  if (!check()) {
    focusFirstInvalid(event.target as HTMLFormElement);
    return;
  }
  busy.value = true;
  failure.value = "";
  try {
    const summary = form.summary.trim();
    const created = await createMutation.mutateAsync({ name: form.name.trim(), role: form.role, ...(summary ? { summary } : {}) });
    await queryClient.invalidateQueries({ queryKey: campaignKey(props.campaignId, "npcs") });
    open.value = false;
    emit("created", { assetId: created.assetId, name: created.name });
  } catch (error) {
    failure.value = t(errorMessageKey(error));
  } finally {
    busy.value = false;
  }
}
</script>

<template>
  <ModalDialog
    v-model="open"
    :title="t('npcs.quickCreate.title')"
    :busy="busy"
  >
    <form
      :id="formId"
      novalidate
      class="flex flex-col gap-4"
      data-track="npcs.quickCreate"
      @submit.prevent="save"
    >
      <FormField
        v-slot="field"
        :label="t('npcs.editor.name')"
        :error="errors.name"
        required
      >
        <TextInput
          :id="field.id"
          v-model="form.name"
          :invalid="field.invalid"
          :aria-describedby="field.describedby"
          :aria-required="field.required"
          autocomplete="off"
        />
      </FormField>
      <FormField
        v-slot="field"
        :label="t('npcs.editor.role')"
        :hint="t('npcs.editor.roleHint')"
      >
        <SelectInput
          :id="field.id"
          v-model="form.role"
          :options="roleOptions"
          :aria-describedby="field.describedby"
        />
      </FormField>
      <FormField
        v-slot="field"
        :label="t('npcs.editor.summary')"
        :error="errors.summary"
      >
        <TextInput
          :id="field.id"
          v-model="form.summary"
          :invalid="field.invalid"
          :aria-describedby="field.describedby"
        />
      </FormField>
      <InfoNote tone="info">
        {{ t("npcs.quickCreate.note") }}
      </InfoNote>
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
        variant="ghost"
        :disabled="busy"
        @click="open = false"
      >
        {{ t("common.actions.cancel") }}
      </BaseButton>
      <BaseButton
        variant="primary"
        type="submit"
        :form="formId"
        icon="aktion-hinzufuegen"
        :loading="busy"
      >
        {{ t("npcs.quickCreate.action") }}
      </BaseButton>
    </template>
  </ModalDialog>
</template>
