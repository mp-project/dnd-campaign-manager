<script setup lang="ts">
/**
 * The plain fields of a feature, one part per section of its editor: `basics` (name, kind, how
 * several copies combine, summary, status, release) and `text` (description and the feature's own
 * sections, each a title with formatted text).
 */
import { computed } from "vue";

import BaseButton from "@/components/base/BaseButton.vue";
import FormField from "@/components/base/FormField.vue";
import IconButton from "@/components/base/IconButton.vue";
import SegmentedControl from "@/components/base/SegmentedControl.vue";
import SelectInput from "@/components/base/SelectInput.vue";
import TextInput from "@/components/base/TextInput.vue";
import ToggleSwitch from "@/components/base/ToggleSwitch.vue";
import RichTextEditor from "@/components/editor/RichTextEditor.vue";
import { useAppI18n } from "@/core/i18n";
import { useLibraryRulesets } from "@/core/campaign/libraryRulesets";
import LibraryRulesetsField from "@/modules/campaigns/components/LibraryRulesetsField.vue";

import { blankSection, type FeatureErrorField, type FeatureForm, STACKING_MODES } from "../featureEditing";
import { FEATURE_TYPES } from "../model";

const form = defineModel<FeatureForm>("form", { required: true });
const props = defineProps<{ errors: Record<FeatureErrorField, string>; partErrors: Record<string, string>; part: "basics" | "text" }>();

const { t } = useAppI18n();
const { inLibrary } = useLibraryRulesets();
const error = (path: string) => props.partErrors[path] ?? "";
// i18n-dynamic: features.types.*, features.editor.stackingModes.*
const typeOptions = computed(() => FEATURE_TYPES.map((value) => ({ value, label: t(`features.types.${value}`) })));
const stackingOptions = computed(() => STACKING_MODES.map((value) => ({ value, label: t(`features.editor.stackingModes.${value}`) })));
const statusOptions = computed(() => [
  { value: "ACTIVE" as const, label: t("common.status.ACTIVE") },
  { value: "DRAFT" as const, label: t("common.status.DRAFT") },
]);

function move(index: number, by: -1 | 1): void {
  const sections = form.value.sections;
  const [section] = sections.splice(index, 1);
  if (section) sections.splice(index + by, 0, section);
}
</script>

<template>
  <div class="flex flex-col gap-5">
    <template v-if="part === 'basics'">
      <FormField
        v-slot="f"
        :label="t('features.create.name')"
        name="name"
        required
        :error="errors.name"
      >
        <TextInput
          :id="f.id"
          v-model="form.name"
          :invalid="f.invalid"
          :aria-describedby="f.describedby"
          :aria-required="f.required || undefined"
        />
      </FormField>
      <div class="grid gap-5 md:grid-cols-2">
        <FormField
          v-slot="f"
          :label="t('features.create.type')"
          name="featureType"
        >
          <SelectInput
            :id="f.id"
            v-model="form.featureType"
            :options="typeOptions"
          />
        </FormField>
        <FormField
          v-slot="f"
          :label="t('features.editor.stacking')"
          name="stackingMode"
          :hint="t('features.editor.stackingHint')"
        >
          <SelectInput
            :id="f.id"
            v-model="form.stackingMode"
            :options="stackingOptions"
            :aria-describedby="f.describedby"
          />
        </FormField>
      </div>
      <FormField
        v-slot="f"
        :label="t('features.create.summary')"
        name="summary"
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
        :label="t('features.editor.status')"
        name="status"
        :hint="inLibrary() ? t('campaigns.library.statusHint') : t('features.editor.statusHint')"
      >
        <SegmentedControl
          v-model="form.status"
          :options="statusOptions"
          :label="t('features.editor.status')"
        />
      </FormField>
      <LibraryRulesetsField v-model="form.rulesetIds" />
      <ToggleSwitch
        v-if="!inLibrary()"
        v-model="form.releasedToPlayers"
        :label="t('features.editor.release')"
        :description="t('features.create.release')"
      />
    </template>

    <template v-else>
      <FormField
        v-slot="f"
        :label="t('features.create.description')"
        name="description"
        :error="errors.description"
      >
        <RichTextEditor
          :id="f.id"
          v-model="form.description"
          :invalid="f.invalid"
        />
      </FormField>
      <fieldset class="flex flex-col gap-3">
        <legend class="text-sm font-semibold text-ink">
          {{ t("features.editor.sections") }}
        </legend>
        <p class="meta">
          {{ t("features.editor.sectionsHint") }}
        </p>
        <div
          v-for="(section, index) in form.sections"
          :key="section.key"
          class="card-sunk flex flex-col gap-3 p-4"
        >
          <div class="flex items-start gap-2">
            <FormField
              v-slot="f"
              :label="t('features.editor.sectionTitle', { n: index + 1 })"
              required
              :error="error(`sections.${index}.title`)"
              class="min-w-0 flex-1"
            >
              <TextInput
                :id="f.id"
                v-model="section.title"
                :invalid="f.invalid"
                :aria-describedby="f.describedby"
                :aria-required="f.required || undefined"
              />
            </FormField>
            <IconButton
              icon="ui-chevron-up"
              size="sm"
              class="mt-7"
              :disabled="index === 0"
              :label="t('features.editor.moveUp', { n: index + 1 })"
              @click="move(index, -1)"
            />
            <IconButton
              icon="ui-chevron-down"
              size="sm"
              class="mt-7"
              :disabled="index === form.sections.length - 1"
              :label="t('features.editor.moveDown', { n: index + 1 })"
              @click="move(index, 1)"
            />
            <IconButton
              icon="aktion-loeschen"
              size="sm"
              class="mt-7"
              :label="t('features.editor.removeSection', { n: index + 1 })"
              @click="form.sections.splice(index, 1)"
            />
          </div>
          <FormField
            v-slot="f"
            :label="t('features.editor.sectionContent')"
            :error="error(`sections.${index}.content`)"
          >
            <RichTextEditor
              :id="f.id"
              v-model="section.content"
              :invalid="f.invalid"
            />
          </FormField>
        </div>
        <div>
          <BaseButton
            icon="aktion-hinzufuegen"
            :disabled="form.sections.length >= 50"
            @click="form.sections.push(blankSection(form.sections))"
          >
            {{ t("features.editor.addSection") }}
          </BaseButton>
        </div>
      </fieldset>
    </template>
  </div>
</template>
