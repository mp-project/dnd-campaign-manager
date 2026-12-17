<script setup lang="ts">
/**
 * The plain fields of a feat, one part per section of the editor: `basics` (name, summary,
 * category of the ruleset, minimum level, how often it may be taken, status, release) and `text`
 * (description). A limit appears only for limited feats, the deciding choice only for feats taken
 * again with another answer; the form empties what no longer applies on saving (`featEditing.ts`).
 */
import { computed } from "vue";

import FormField from "@/components/base/FormField.vue";
import SegmentedControl from "@/components/base/SegmentedControl.vue";
import SelectInput from "@/components/base/SelectInput.vue";
import TextInput from "@/components/base/TextInput.vue";
import ToggleSwitch from "@/components/base/ToggleSwitch.vue";
import RichTextEditor from "@/components/editor/RichTextEditor.vue";
import { useAppI18n } from "@/core/i18n";
import { useLibraryRulesets } from "@/core/campaign/libraryRulesets";
import LibraryRulesetsField from "@/modules/campaigns/components/LibraryRulesetsField.vue";

import type { FeatCategory } from "../api";
import { type FeatErrors, type FeatForm, REPEATABILITY_MODES } from "../featEditing";

const form = defineModel<FeatForm>("form", { required: true });
const props = defineProps<{
  errors: FeatErrors;
  /** The categories the campaign's ruleset allows; a stored other one stays offered. */
  categories: readonly FeatCategory[];
  part: "basics" | "text";
}>();

const { t } = useAppI18n();
const { inLibrary } = useLibraryRulesets();
// i18n-dynamic: feats.categories.*, feats.editor.repeatabilityModes.*
const statusOptions = computed(() => [
  { value: "ACTIVE" as const, label: t("common.status.ACTIVE") },
  { value: "DRAFT" as const, label: t("common.status.DRAFT") },
]);
const categoryOptions = computed(() =>
  [...new Set([...props.categories, form.value.category])].map((value) => ({ value, label: t(`feats.categories.${value}`) })),
);
const modeOptions = REPEATABILITY_MODES.map((value) => ({ value, label: t(`feats.editor.repeatabilityModes.${value}`) }));
/** Choices that tell the times apart: they must be answered (at least one selection). */
const choiceOptions = computed(() => form.value.choices.map((row) => ({ value: row.key, label: row.label.trim() || row.key })));
</script>

<template>
  <div class="flex flex-col gap-5">
    <template v-if="part === 'basics'">
      <FormField
        v-slot="f"
        :label="t('feats.editor.name')"
        name="name"
        required
        :error="errors.name"
      >
        <TextInput
          :id="f.id"
          v-model="form.name"
          :placeholder="t('feats.editor.namePlaceholder')"
          :invalid="f.invalid"
          :aria-describedby="f.describedby"
          :aria-required="f.required || undefined"
        />
      </FormField>
      <FormField
        v-slot="f"
        :label="t('feats.editor.summary')"
        name="summary"
        :hint="t('feats.editor.summaryHint')"
        :error="errors.summary"
      >
        <TextInput
          :id="f.id"
          v-model="form.summary"
          :invalid="f.invalid"
          :aria-describedby="f.describedby"
        />
      </FormField>
      <div class="grid gap-4 md:grid-cols-2">
        <FormField
          v-slot="f"
          :label="t('feats.editor.category')"
          name="category"
          :hint="categories.length === 1 ? t('feats.editor.categoryHint') : undefined"
          :error="errors.category"
        >
          <SelectInput
            :id="f.id"
            v-model="form.category"
            :options="categoryOptions"
            :invalid="f.invalid"
            :aria-describedby="f.describedby"
          />
        </FormField>
        <FormField
          v-slot="f"
          :label="t('feats.editor.minimumLevel')"
          name="minimumCharacterLevel"
          :hint="t('feats.editor.minimumLevelHint')"
          :error="errors.minimumCharacterLevel"
        >
          <TextInput
            :id="f.id"
            v-model="form.minimumCharacterLevel"
            inputmode="numeric"
            :invalid="f.invalid"
            :aria-describedby="f.describedby"
          />
        </FormField>
      </div>
      <div class="grid gap-4 md:grid-cols-2">
        <FormField
          v-slot="f"
          :label="t('feats.editor.repeatability')"
          name="repeatabilityMode"
        >
          <SelectInput
            :id="f.id"
            v-model="form.repeatabilityMode"
            :options="modeOptions"
          />
        </FormField>
        <FormField
          v-if="form.repeatabilityMode === 'LIMITED'"
          v-slot="f"
          :label="t('feats.editor.maximumOccurrences')"
          name="maximumOccurrences"
          required
          :error="errors.maximumOccurrences"
        >
          <TextInput
            :id="f.id"
            v-model="form.maximumOccurrences"
            inputmode="numeric"
            :invalid="f.invalid"
            :aria-describedby="f.describedby"
            :aria-required="f.required || undefined"
          />
        </FormField>
        <FormField
          v-else-if="form.repeatabilityMode === 'DISTINCT_BY_CHOICE'"
          v-slot="f"
          :label="t('feats.editor.repeatabilityChoice')"
          name="repeatabilityChoiceKey"
          required
          :hint="choiceOptions.length ? t('feats.editor.repeatabilityChoiceHint') : t('feats.editor.repeatabilityNoChoice')"
          :error="errors.repeatabilityChoiceKey"
        >
          <SelectInput
            :id="f.id"
            v-model="form.repeatabilityChoiceKey"
            :options="choiceOptions"
            :placeholder="t('feats.editor.repeatabilityChoicePlaceholder')"
            :invalid="f.invalid"
            :aria-describedby="f.describedby"
            :aria-required="f.required || undefined"
          />
        </FormField>
      </div>
      <FormField
        :label="t('feats.editor.status')"
        name="status"
        :hint="inLibrary() ? t('campaigns.library.statusHint') : t('feats.editor.statusHint')"
      >
        <SegmentedControl
          v-model="form.status"
          :options="statusOptions"
          :label="t('feats.editor.status')"
        />
      </FormField>
      <LibraryRulesetsField v-model="form.rulesetIds" />
      <ToggleSwitch
        v-if="!inLibrary()"
        v-model="form.releasedToPlayers"
        :label="t('feats.editor.release')"
        :description="t('feats.editor.releaseHint')"
      />
    </template>

    <FormField
      v-else
      v-slot="f"
      :label="t('feats.editor.description')"
      name="description"
      :hint="t('feats.editor.descriptionHint')"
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
