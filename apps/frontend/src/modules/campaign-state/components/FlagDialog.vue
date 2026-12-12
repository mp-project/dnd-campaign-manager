<script setup lang="ts">
/**
 * Creating a story flag or renaming and describing one. A new flag starts unset (it is set on the
 * flags page, or by the game later). Changes go through `useVersionedForm`; a name another flag of
 * the campaign has is refused at the field, before sending and as the API's 409 `nameTaken`.
 * Also opened from the condition editor with a name typed there (`suggestedName`), so a missing
 * flag can be created where it is needed (`created`).
 */
import { useQueryClient } from "@tanstack/vue-query";
import { computed, ref, watch } from "vue";

import BaseButton from "@/components/base/BaseButton.vue";
import FormField from "@/components/base/FormField.vue";
import TextArea from "@/components/base/TextArea.vue";
import TextInput from "@/components/base/TextInput.vue";
import ModalDialog from "@/components/content/ModalDialog.vue";
import InfoNote from "@/components/page/InfoNote.vue";
import VersionConflictNote from "@/components/page/VersionConflictNote.vue";
import { errorMessageKey } from "@/core/api/errors";
import { campaignKey } from "@/core/api/queryClient";
import { useAppI18n } from "@/core/i18n";
import { focusFirstInvalid } from "@/core/ui/focusInvalid";
import { useVersionedForm } from "@/core/ui/versionedForm";

import { type CampaignFlag, createCampaignFlag, updateCampaignFlag } from "../api";
import {
  blankFlagForm,
  checkFlag,
  createFlagBodyOf,
  FLAG_DESCRIPTION_MAX,
  FLAG_NAME_MAX,
  type FlagErrors,
  flagChangesOf,
  flagFormOf,
  isNameTaken,
} from "../flagEditing";

const props = defineProps<{
  campaignId: string;
  /** The flag to change; null for a new one. */
  flag: CampaignFlag | null;
  /** Names of the campaign's other flags (a name is unique regardless of case). */
  takenNames?: readonly string[];
  /** A name to start a new flag with. */
  suggestedName?: string;
}>();
const open = defineModel<boolean>({ default: false });
const emit = defineEmits<{ created: [flag: CampaignFlag] }>();

const { t } = useAppI18n();
const queryClient = useQueryClient();
const reload = () => queryClient.invalidateQueries({ queryKey: campaignKey(props.campaignId, "campaign-state") });

const editing = useVersionedForm({
  stored: () => (props.flag ? flagFormOf(props.flag) : null),
  blank: () => ({ ...blankFlagForm(), name: props.suggestedName?.trim() ?? "" }),
  key: () => props.flag?.id ?? `new:${props.suggestedName ?? ""}`,
});
const form = editing.form;
const errors = ref<FlagErrors>({});
const formElement = ref<HTMLFormElement | null>(null);

watch(open, (now) => {
  if (now) {
    editing.discard();
    errors.value = {};
  }
});

const others = computed(() => (props.takenNames ?? []).filter((name) => name !== props.flag?.name));

function errorText(key: keyof FlagErrors): string | undefined {
  const error = errors.value[key];
  if (error === "required") return t("campaign-state.flags.errors.nameRequired");
  if (error === "taken") return t("campaign-state.flags.errors.nameTaken");
  if (error === "tooLong") return t("campaign-state.flags.errors.tooLong", { max: key === "name" ? FLAG_NAME_MAX : FLAG_DESCRIPTION_MAX });
  return undefined;
}

/** A taken name shows at the field; everything else below the form. */
function messageOf(error: unknown): string {
  if (isNameTaken(error)) {
    errors.value = { ...errors.value, name: "taken" };
    return "";
  }
  return t(errorMessageKey(error));
}

async function save(): Promise<void> {
  errors.value = checkFlag(form, others.value);
  if (Object.keys(errors.value).length > 0) {
    if (formElement.value) focusFirstInvalid(formElement.value);
    return;
  }
  const flag = props.flag;
  if (flag) {
    const body = flagChangesOf(form, flagFormOf(flag), flag.version);
    if (!body) {
      open.value = false;
      return;
    }
    if (await editing.submit(() => updateCampaignFlag(props.campaignId, flag.id, body), { reload, messageOf })) {
      await reload();
      open.value = false;
    }
    return;
  }
  const created = await editing.submit(() => createCampaignFlag(props.campaignId, createFlagBodyOf(form)), { reload, messageOf });
  if (created) {
    await reload();
    emit("created", created);
    open.value = false;
  }
}
</script>

<template>
  <ModalDialog
    v-model="open"
    :title="flag ? t('campaign-state.flags.editTitle') : t('campaign-state.flags.newTitle')"
    :busy="editing.busy.value"
  >
    <form
      ref="formElement"
      class="flex flex-col gap-4"
      novalidate
      @submit.prevent="save"
    >
      <VersionConflictNote
        v-if="editing.conflict.value"
        :asked="editing.asked.value"
        @discard="editing.discard()"
        @keep="editing.keep(save)"
      />
      <FormField
        v-slot="f"
        name="name"
        :label="t('campaign-state.flags.name')"
        :hint="t('campaign-state.flags.nameHint')"
        :error="errorText('name')"
        required
      >
        <TextInput
          :id="f.id"
          v-model="form.name"
          :aria-describedby="f.describedby"
          :aria-required="f.required"
          :invalid="!!errorText('name')"
          :maxlength="FLAG_NAME_MAX"
        />
      </FormField>
      <FormField
        v-slot="f"
        name="description"
        :label="t('campaign-state.flags.description')"
        :hint="t('campaign-state.flags.descriptionHint')"
        :error="errorText('description')"
      >
        <TextArea
          :id="f.id"
          v-model="form.description"
          :aria-describedby="f.describedby"
          :invalid="!!errorText('description')"
          :rows="3"
        />
      </FormField>
      <InfoNote
        v-if="editing.failure.value"
        tone="danger"
        announce
      >
        {{ editing.failure.value }}
      </InfoNote>
      <button
        type="submit"
        class="hidden"
        tabindex="-1"
        aria-hidden="true"
      />
    </form>
    <template #footer>
      <BaseButton
        :disabled="editing.busy.value"
        @click="open = false"
      >
        {{ t("common.actions.cancel") }}
      </BaseButton>
      <BaseButton
        variant="primary"
        icon="aktion-speichern"
        :loading="editing.busy.value"
        @click="save"
      >
        {{ flag ? t("common.actions.save") : t("campaign-state.flags.create") }}
      </BaseButton>
    </template>
  </ModalDialog>
</template>
