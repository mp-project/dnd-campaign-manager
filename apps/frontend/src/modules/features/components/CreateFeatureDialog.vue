<script setup lang="ts">
/**
 * The short feature editor (decision of 06.12.): a new own feature with name, type, short
 * description and text, created from the editor of content granting it ("Neues Merkmal anlegen"
 * below the feature search) and chosen there at once (`created` with its asset). It opens over the
 * editor, which keeps its input. Parameters, effects and the rest come with the full editor.
 */
import { useMutation, useQueryClient } from "@tanstack/vue-query";
import { computed, reactive, ref, watch } from "vue";

import BaseButton from "@/components/base/BaseButton.vue";
import FormField from "@/components/base/FormField.vue";
import SelectInput from "@/components/base/SelectInput.vue";
import TextInput from "@/components/base/TextInput.vue";
import ModalDialog from "@/components/content/ModalDialog.vue";
import RichTextEditor from "@/components/editor/RichTextEditor.vue";
import InfoNote from "@/components/page/InfoNote.vue";
import { errorMessageKey, isApiError } from "@/core/api/errors";
import { campaignKey } from "@/core/api/queryClient";
import { useAppI18n } from "@/core/i18n";
import { focusFirstInvalid } from "@/core/ui/focusInvalid";

import { createCampaignFeature, type CreateFeatureBody } from "../api";
import { FEATURE_TYPES, type FeatureType } from "../model";

const open = defineModel<boolean>({ required: true });
const props = defineProps<{ campaignId: string; /** The term typed into the search, as the name to start from. */ name?: string }>();
const emit = defineEmits<{ created: [assetId: string] }>();

const { t } = useAppI18n();
const queryClient = useQueryClient();
const formId = "create-feature";
const form = reactive({ name: "", featureType: "PASSIVE" as FeatureType, summary: "", description: "" });
const errors = reactive<{ name?: string; summary?: string }>({});
const failure = ref("");
const busy = ref(false);

// i18n-dynamic: features.types.*
const typeOptions = computed(() => FEATURE_TYPES.map((value) => ({ value, label: t(`features.types.${value}`) })));

watch(
  open,
  (isOpen) => {
    if (!isOpen) return;
    Object.assign(form, { name: props.name?.trim() ?? "", featureType: "PASSIVE", summary: "", description: "" });
    delete errors.name;
    delete errors.summary;
    failure.value = "";
  },
  { immediate: true },
);

const createMutation = useMutation({ mutationFn: (body: CreateFeatureBody) => createCampaignFeature(props.campaignId, body) });

function check(): boolean {
  errors.name = form.name.trim() ? (form.name.trim().length > 160 ? t("features.create.errors.nameLong") : undefined) : t("features.create.errors.name");
  errors.summary = form.summary.trim().length > 500 ? t("features.create.errors.summaryLong") : undefined;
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
    const created = await createMutation.mutateAsync({
      name: form.name.trim(),
      featureType: form.featureType,
      summary: form.summary.trim() || null,
      description: form.description.trim() || null,
    });
    await queryClient.invalidateQueries({ queryKey: campaignKey(props.campaignId, "features") });
    open.value = false;
    emit("created", created.assetId);
  } catch (error) {
    if (isApiError(error) && error.status === 409 && (error.details as { reason?: unknown } | null)?.reason === "codeTaken") {
      errors.name = t("features.create.errors.codeTaken");
    } else {
      failure.value = t(errorMessageKey(error));
    }
  } finally {
    busy.value = false;
  }
}
</script>

<template>
  <ModalDialog
    v-model="open"
    :title="t('features.create.title')"
    :busy="busy"
  >
    <form
      :id="formId"
      novalidate
      class="flex flex-col gap-4"
      data-track="features.create"
      @submit.prevent="save"
    >
      <FormField
        v-slot="field"
        :label="t('features.create.name')"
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
        :label="t('features.create.type')"
        :hint="t('features.create.typeHint')"
      >
        <SelectInput
          :id="field.id"
          v-model="form.featureType"
          :options="typeOptions"
          :aria-describedby="field.describedby"
        />
      </FormField>
      <FormField
        v-slot="field"
        :label="t('features.create.summary')"
        :error="errors.summary"
      >
        <TextInput
          :id="field.id"
          v-model="form.summary"
          :invalid="field.invalid"
          :aria-describedby="field.describedby"
        />
      </FormField>
      <FormField
        v-slot="field"
        :label="t('features.create.description')"
      >
        <RichTextEditor
          :id="field.id"
          v-model="form.description"
          :aria-describedby="field.describedby"
        />
      </FormField>
      <InfoNote tone="info">
        {{ t("features.create.release") }}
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
        {{ t("features.create.action") }}
      </BaseButton>
    </template>
  </ModalDialog>
</template>
