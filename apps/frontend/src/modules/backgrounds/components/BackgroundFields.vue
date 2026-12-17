<script setup lang="ts">
/**
 * The plain fields of a background, one part per section of the editor: `basics` (name, summary,
 * whether the ruleset's customizing applies (2014 rules only), status, release) and `text`
 * (description).
 */
import { computed } from "vue";

import FormField from "@/components/base/FormField.vue";
import SegmentedControl from "@/components/base/SegmentedControl.vue";
import TextInput from "@/components/base/TextInput.vue";
import ToggleSwitch from "@/components/base/ToggleSwitch.vue";
import RichTextEditor from "@/components/editor/RichTextEditor.vue";
import { useAppI18n } from "@/core/i18n";
import { useLibraryRulesets } from "@/core/campaign/libraryRulesets";
import LibraryRulesetsField from "@/modules/campaigns/components/LibraryRulesetsField.vue";

import { type BackgroundErrors, type BackgroundForm, CUSTOMIZATION_MODES } from "../backgroundEditing";
import { EDITION_2024 } from "../backgroundParts";

const form = defineModel<BackgroundForm>("form", { required: true });
const props = defineProps<{
  errors: BackgroundErrors;
  /** Edition year of the campaign's ruleset; null while unknown. */
  edition: number | null;
  part: "basics" | "text";
}>();

const { t } = useAppI18n();
const { inLibrary } = useLibraryRulesets();
const statusOptions = computed(() => [
  { value: "ACTIVE" as const, label: t("common.status.ACTIVE") },
  { value: "DRAFT" as const, label: t("common.status.DRAFT") },
]);
// i18n-dynamic: backgrounds.editor.customizationModes.*
const customizationOptions = CUSTOMIZATION_MODES.map((value) => ({ value, label: t(`backgrounds.editor.customizationModes.${value}`) }));
/** Customizing is a rule of 2014; a stored one stays visible so it can be switched off. */
const showCustomization = computed(
  () => props.edition === null || props.edition < EDITION_2024 || form.value.customizationMode !== "FIXED",
);
</script>

<template>
  <div class="flex flex-col gap-5">
    <template v-if="part === 'basics'">
      <FormField
        v-slot="f"
        :label="t('backgrounds.editor.name')"
        name="name"
        required
        :error="errors.name"
      >
        <TextInput
          :id="f.id"
          v-model="form.name"
          :placeholder="t('backgrounds.editor.namePlaceholder')"
          :invalid="f.invalid"
          :aria-describedby="f.describedby"
          :aria-required="f.required || undefined"
        />
      </FormField>
      <FormField
        v-slot="f"
        :label="t('backgrounds.editor.summary')"
        name="summary"
        :hint="t('backgrounds.editor.summaryHint')"
        :error="errors.summary"
      >
        <TextInput
          :id="f.id"
          v-model="form.summary"
          :invalid="f.invalid"
          :aria-describedby="f.describedby"
        />
      </FormField>
      <FormField
        v-if="showCustomization"
        :label="t('backgrounds.editor.customization')"
        name="customizationMode"
        :hint="t('backgrounds.editor.customizationHint')"
        :error="errors.customizationMode"
      >
        <SegmentedControl
          v-model="form.customizationMode"
          :options="customizationOptions"
          :label="t('backgrounds.editor.customization')"
        />
      </FormField>
      <FormField
        :label="t('backgrounds.editor.status')"
        name="status"
        :hint="inLibrary() ? t('campaigns.library.statusHint') : t('backgrounds.editor.statusHint')"
      >
        <SegmentedControl
          v-model="form.status"
          :options="statusOptions"
          :label="t('backgrounds.editor.status')"
        />
      </FormField>
      <LibraryRulesetsField v-model="form.rulesetIds" />
      <ToggleSwitch
        v-if="!inLibrary()"
        v-model="form.releasedToPlayers"
        :label="t('backgrounds.editor.release')"
        :description="t('backgrounds.editor.releaseHint')"
      />
    </template>

    <FormField
      v-else
      v-slot="f"
      :label="t('backgrounds.editor.description')"
      name="description"
      :hint="t('backgrounds.editor.descriptionHint')"
      :error="errors.description"
    >
      <RichTextEditor
        :id="f.id"
        v-model="form.description"
        :invalid="f.invalid"
      />
    </FormField>
  </div>
</template>
