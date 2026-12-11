<script setup lang="ts">
/**
 * The plain fields of a storyline, one part per editor section: `basics` (name, summary, structure
 * with a sketch of what it means, status, and once it exists where it stands in the game; a new
 * storyline is always planned) and `texts` (description, the game master's notes).
 */
import { computed } from "vue";

import FormField from "@/components/base/FormField.vue";
import SegmentedControl from "@/components/base/SegmentedControl.vue";
import SelectInput from "@/components/base/SelectInput.vue";
import TextArea from "@/components/base/TextArea.vue";
import TextInput from "@/components/base/TextInput.vue";
import RichTextEditor from "@/components/editor/RichTextEditor.vue";
import { useAppI18n } from "@/core/i18n";

import { STORYLINE_STATES, STORYLINE_STRUCTURES } from "../model";
import type { StorylineForm } from "../storylineEditing";
import StructureSketch from "./StructureSketch.vue";

const form = defineModel<StorylineForm>("form", { required: true });
const props = defineProps<{
  errors: Record<string, string>;
  part: "basics" | "texts";
  /** A new storyline starts planned; its game state changes once it exists. */
  isNew: boolean;
}>();

const { t } = useAppI18n();
const error = (path: string) => props.errors[path] ?? "";

// i18n-dynamic: storylines.structures.*, storylines.states.*
const structureOptions = computed(() => STORYLINE_STRUCTURES.map((value) => ({ value, label: t(`storylines.structures.${value}`) })));
const stateOptions = computed(() => STORYLINE_STATES.map((value) => ({ value, label: t(`storylines.states.${value}`) })));
const statusOptions = computed(() => [
  { value: "DRAFT" as const, label: t("common.status.DRAFT") },
  { value: "ACTIVE" as const, label: t("common.status.ACTIVE") },
]);
</script>

<template>
  <div class="flex flex-col gap-4">
    <template v-if="part === 'basics'">
      <FormField
        v-slot="f"
        :label="t('storylines.editor.name')"
        name="name"
        required
        :error="error('name')"
      >
        <TextInput
          :id="f.id"
          v-model="form.name"
          :placeholder="t('storylines.editor.namePlaceholder')"
          :invalid="f.invalid"
          :aria-describedby="f.describedby"
          :aria-required="f.required || undefined"
        />
      </FormField>
      <FormField
        v-slot="f"
        :label="t('storylines.editor.summary')"
        name="summary"
        :hint="t('storylines.editor.summaryHint')"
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
        :label="t('storylines.editor.structure')"
        name="structure"
        :error="error('structure')"
      >
        <div class="flex flex-col gap-3">
          <SegmentedControl
            v-model="form.structure"
            :options="structureOptions"
            :label="t('storylines.editor.structure')"
          />
          <StructureSketch :structure="form.structure" />
        </div>
      </FormField>
      <FormField
        v-if="!isNew"
        v-slot="f"
        :label="t('storylines.editor.state')"
        name="state"
        :hint="t('storylines.editor.stateHint')"
      >
        <SelectInput
          :id="f.id"
          v-model="form.state"
          :options="stateOptions"
          :aria-describedby="f.describedby"
        />
      </FormField>
      <FormField
        :label="t('storylines.editor.status')"
        name="status"
        :hint="t('storylines.editor.statusHint')"
      >
        <SegmentedControl
          v-model="form.status"
          :options="statusOptions"
          :label="t('storylines.editor.status')"
        />
      </FormField>
    </template>

    <template v-else>
      <FormField
        v-slot="f"
        :label="t('storylines.editor.description')"
        name="description"
        :hint="t('storylines.editor.descriptionHint')"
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
        :label="t('storylines.editor.gmNotes')"
        name="gmNotes"
        :hint="t('storylines.editor.gmNotesHint')"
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
