<script setup lang="ts">
/**
 * Opens an account: the faction, person or place (world, region, city or village) the group
 * has a reputation with, and where it starts (0 unless the game master says otherwise, with an
 * optional note). Subjects that already have an account aren't offered.
 */
import { useMutation, useQueryClient } from "@tanstack/vue-query";
import { computed, reactive, ref, watch } from "vue";

import BaseButton from "@/components/base/BaseButton.vue";
import FormField from "@/components/base/FormField.vue";
import TextArea from "@/components/base/TextArea.vue";
import TextInput from "@/components/base/TextInput.vue";
import ModalDialog from "@/components/content/ModalDialog.vue";
import InfoNote from "@/components/page/InfoNote.vue";
import { campaignKey } from "@/core/api/queryClient";
import { useCampaignQuery } from "@/core/campaign/campaignQuery";
import { useAppI18n } from "@/core/i18n";
import { focusFirstInvalid } from "@/core/ui/focusInvalid";
import { locationsQuery } from "@/modules/locations/queries";
import ContentReferenceInput from "@/modules/search/components/ContentReferenceInput.vue";

import { createReputationAccount, type ReputationAccountItem } from "../api";
import { reputationReasonOf, useReputationErrorText } from "../errors";
import { parseSigned, REPUTATION_LOCATION_TYPES, REPUTATION_MAX, REPUTATION_MIN, SUBJECT_TYPES } from "../model";

const NOTE_MAX = 500;

const open = defineModel<boolean>({ required: true });
const props = defineProps<{
  campaignId: string;
  /** Subjects that have an account already. */
  taken: readonly string[];
  /** A subject to start with (from its own dialog). */
  subjectAssetId?: string | null;
}>();
const emit = defineEmits<{ created: [account: ReputationAccountItem] }>();

const { t } = useAppI18n();
const errorText = useReputationErrorText();
const queryClient = useQueryClient();
const formId = "create-reputation-account";

/** Places of other kinds (caves, buildings, rooms …) aren't offered: they have no reputation. */
const places = useCampaignQuery(() => props.campaignId, (id) => locationsQuery(id), () => open.value);
const excluded = computed(() => [
  ...props.taken,
  ...(places.data.value ?? [])
    .filter((place) => !(REPUTATION_LOCATION_TYPES as readonly string[]).includes(place.type))
    .map((place) => place.assetId),
]);
const form = reactive({ subject: null as string | null, points: "", note: "" });
const errors = reactive<{ subject?: string; points?: string; note?: string }>({});
const failure = ref("");
const busy = ref(false);

watch(
  open,
  (isOpen) => {
    if (!isOpen) return;
    Object.assign(form, { subject: props.subjectAssetId ?? null, points: "", note: "" });
    delete errors.subject;
    delete errors.points;
    delete errors.note;
    failure.value = "";
  },
  { immediate: true },
);

const createMutation = useMutation({
  mutationFn: (body: Parameters<typeof createReputationAccount>[1]) => createReputationAccount(props.campaignId, body),
});

function check(): boolean {
  errors.subject = form.subject ? undefined : t("reputation.create.errors.subjectRequired");
  const points = form.points.trim() ? parseSigned(form.points) : 0;
  errors.points =
    points === null || points < REPUTATION_MIN || points > REPUTATION_MAX
      ? t("reputation.create.errors.points", { min: REPUTATION_MIN, max: REPUTATION_MAX })
      : undefined;
  errors.note = form.note.trim().length > NOTE_MAX ? t("reputation.errors.noteTooLong", { max: NOTE_MAX }) : undefined;
  return !errors.subject && !errors.points && !errors.note;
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
    const note = form.note.trim();
    const created = await createMutation.mutateAsync({
      subjectAssetId: form.subject!,
      points: form.points.trim() ? parseSigned(form.points)! : 0,
      ...(note ? { note } : {}),
    });
    await queryClient.invalidateQueries({ queryKey: campaignKey(props.campaignId, "reputation") });
    open.value = false;
    emit("created", created);
  } catch (error) {
    // What is wrong with the chosen subject shows at its field.
    if (reputationReasonOf(error)?.startsWith("subject") || reputationReasonOf(error) === "accountExists") errors.subject = errorText(error);
    else failure.value = errorText(error);
  } finally {
    busy.value = false;
  }
}
</script>

<template>
  <ModalDialog
    v-model="open"
    :title="t('reputation.create.title')"
    :busy="busy"
  >
    <form
      :id="formId"
      novalidate
      class="flex flex-col gap-4"
      data-track="reputation.create"
      @submit.prevent="save"
    >
      <FormField
        v-slot="field"
        :label="t('reputation.create.subject')"
        :hint="t('reputation.create.subjectHint')"
        :error="errors.subject"
        required
      >
        <ContentReferenceInput
          :id="field.id"
          v-model="form.subject"
          :campaign-id="campaignId"
          :types="SUBJECT_TYPES"
          icon="ui-scale"
          :exclude="excluded"
          :invalid="field.invalid"
        />
      </FormField>
      <FormField
        v-slot="field"
        :label="t('reputation.create.points')"
        :hint="t('reputation.create.pointsHint')"
        :error="errors.points"
      >
        <TextInput
          :id="field.id"
          v-model="form.points"
          class="max-w-40"
          inputmode="numeric"
          autocomplete="off"
          placeholder="0"
          :invalid="field.invalid"
          :aria-describedby="field.describedby"
        />
      </FormField>
      <FormField
        v-slot="field"
        :label="t('reputation.create.note')"
        :error="errors.note"
      >
        <TextArea
          :id="field.id"
          v-model="form.note"
          :rows="2"
          :invalid="field.invalid"
          :aria-describedby="field.describedby"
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
        {{ t("reputation.create.submit") }}
      </BaseButton>
    </template>
  </ModalDialog>
</template>
