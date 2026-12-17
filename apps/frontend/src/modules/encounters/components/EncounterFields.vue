<script setup lang="ts">
/**
 * The plain fields of an encounter, one part per editor section: `basics` (name, kind, summary,
 * status), `setting` (the place, when it happens, the opponents' alignment) and `texts`
 * (description, the game master's notes).
 */
import { computed } from "vue";

import FormField from "@/components/base/FormField.vue";
import SegmentedControl from "@/components/base/SegmentedControl.vue";
import SelectInput from "@/components/base/SelectInput.vue";
import TextArea from "@/components/base/TextArea.vue";
import TextInput from "@/components/base/TextInput.vue";
import RichTextEditor from "@/components/editor/RichTextEditor.vue";
import { useAppI18n } from "@/core/i18n";
import ContentReferenceInput from "@/modules/search/components/ContentReferenceInput.vue";
import { useLibraryRulesets } from "@/core/campaign/libraryRulesets";

import type { EncounterForm } from "../encounterEditing";
import { ENCOUNTER_ALIGNMENTS, ENCOUNTER_TRIGGERS, ENCOUNTER_TYPES } from "../model";

const form = defineModel<EncounterForm>("form", { required: true });
const props = defineProps<{
  campaignId: string;
  errors: Record<string, string>;
  part: "basics" | "setting" | "texts";
}>();

const { t } = useAppI18n();
const { inLibrary } = useLibraryRulesets();
const error = (path: string) => props.errors[path] ?? "";

// i18n-dynamic: encounters.types.*, encounters.triggers.*, encounters.alignments.*
const typeOptions = computed(() => ENCOUNTER_TYPES.map((value) => ({ value, label: t(`encounters.types.${value}`) })));
const statusOptions = computed(() => [
  { value: "ACTIVE" as const, label: t("common.status.ACTIVE") },
  { value: "DRAFT" as const, label: t("common.status.DRAFT") },
]);
const triggerOptions = computed(() => [
  { value: "" as const, label: t("encounters.editor.noTrigger") },
  ...ENCOUNTER_TRIGGERS.map((value) => ({ value, label: t(`encounters.triggers.${value}`) })),
]);
const alignmentOptions = computed(() => [
  { value: "" as const, label: t("encounters.editor.noAlignment") },
  ...ENCOUNTER_ALIGNMENTS.map((value) => ({ value, label: t(`encounters.alignments.${value}`) })),
]);
</script>

<template>
  <div class="flex flex-col gap-4">
    <template v-if="part === 'basics'">
      <FormField
        v-slot="f"
        :label="t('encounters.editor.name')"
        name="name"
        required
        :error="error('name')"
      >
        <TextInput
          :id="f.id"
          v-model="form.name"
          :placeholder="t('encounters.editor.namePlaceholder')"
          :invalid="f.invalid"
          :aria-describedby="f.describedby"
          :aria-required="f.required || undefined"
        />
      </FormField>
      <FormField
        v-slot="f"
        :label="t('encounters.editor.type')"
        name="type"
        :hint="t('encounters.editor.typeHint')"
      >
        <SelectInput
          :id="f.id"
          v-model="form.type"
          :options="typeOptions"
          :aria-describedby="f.describedby"
        />
      </FormField>
      <FormField
        v-slot="f"
        :label="t('encounters.editor.summary')"
        name="summary"
        :hint="t('encounters.editor.summaryHint')"
        :error="error('summary')"
      >
        <TextInput
          :id="f.id"
          v-model="form.summary"
          :invalid="f.invalid"
          :aria-describedby="f.describedby"
        />
      </FormField>
      <FormField
        :label="t('encounters.editor.status')"
        name="status"
        :hint="inLibrary() ? t('campaigns.library.statusHint') : t('encounters.editor.statusHint')"
      >
        <SegmentedControl
          v-model="form.status"
          :options="statusOptions"
          :label="t('encounters.editor.status')"
        />
      </FormField>
    </template>

    <template v-else-if="part === 'setting'">
      <FormField
        :label="t('encounters.editor.location')"
        name="locationAssetId"
        :error="error('locationAssetId')"
      >
        <ContentReferenceInput
          id="encounter-location"
          v-model="form.locationAssetId"
          :campaign-id="campaignId"
          :types="['LOCATION']"
          icon="nav-orte"
          :hint="t('encounters.editor.locationHint')"
          :invalid="!!error('locationAssetId')"
        />
      </FormField>
      <FormField
        v-slot="f"
        :label="t('encounters.editor.trigger')"
        name="triggerTiming"
        :hint="t('encounters.editor.triggerHint')"
      >
        <SelectInput
          :id="f.id"
          v-model="form.triggerTiming"
          :options="triggerOptions"
          :aria-describedby="f.describedby"
        />
      </FormField>
      <FormField
        v-slot="f"
        :label="t('encounters.editor.triggerText')"
        name="triggerText"
        :hint="t('encounters.editor.triggerTextHint')"
        :error="error('triggerText')"
      >
        <TextInput
          :id="f.id"
          v-model="form.triggerText"
          :invalid="f.invalid"
          :aria-describedby="f.describedby"
        />
      </FormField>
      <FormField
        v-slot="f"
        :label="t('encounters.editor.opposingAlignment')"
        name="opposingAlignment"
        :hint="t('encounters.editor.opposingAlignmentHint')"
      >
        <SelectInput
          :id="f.id"
          v-model="form.opposingAlignment"
          :options="alignmentOptions"
          :aria-describedby="f.describedby"
        />
      </FormField>
    </template>

    <template v-else>
      <FormField
        v-slot="f"
        :label="t('encounters.editor.description')"
        name="description"
        :hint="t('encounters.editor.descriptionHint')"
        :error="error('description')"
      >
        <RichTextEditor
          :id="f.id"
          v-model="form.description"
          :invalid="f.invalid"
        />
      </FormField>
      <FormField
        v-slot="f"
        :label="t('encounters.editor.gmNotes')"
        name="gmNotes"
        :hint="t('encounters.editor.gmNotesHint')"
        :error="error('gmNotes')"
      >
        <TextArea
          :id="f.id"
          v-model="form.gmNotes"
          :rows="4"
          :invalid="f.invalid"
          :aria-describedby="f.describedby"
        />
      </FormField>
    </template>
  </div>
</template>
