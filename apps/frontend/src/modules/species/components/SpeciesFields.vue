<script setup lang="ts">
/**
 * The plain fields of a species, one part per section of the editor: `basics` (name, summary,
 * creature type, status, release) and `text` (description).
 */
import { computed } from "vue";

import FormField from "@/components/base/FormField.vue";
import SegmentedControl from "@/components/base/SegmentedControl.vue";
import SelectInput from "@/components/base/SelectInput.vue";
import TextInput from "@/components/base/TextInput.vue";
import ToggleSwitch from "@/components/base/ToggleSwitch.vue";
import RichTextEditor from "@/components/editor/RichTextEditor.vue";
import { useLibraryRulesets } from "@/core/campaign/libraryRulesets";
import LibraryRulesetsField from "@/modules/campaigns/components/LibraryRulesetsField.vue";

import { CREATURE_TYPES, useSpeciesFormat } from "../format";
import type { SpeciesErrors, SpeciesForm } from "../speciesEditing";
import { useSpeciesI18n } from "../i18n";

const form = defineModel<SpeciesForm>("form", { required: true });
defineProps<{ errors: SpeciesErrors; part: "basics" | "text" }>();

const { t } = useSpeciesI18n();
const { inLibrary } = useLibraryRulesets();
const format = useSpeciesFormat();
const statusOptions = computed(() => [
  { value: "ACTIVE" as const, label: t("common.status.ACTIVE") },
  { value: "DRAFT" as const, label: t("common.status.DRAFT") },
]);
const creatureTypeOptions = CREATURE_TYPES.map((value) => ({ value, label: format.creatureType(value) }));
</script>

<template>
  <div class="flex flex-col gap-5">
    <template v-if="part === 'basics'">
      <FormField
        v-slot="f"
        :label="t('species.editor.name')"
        name="name"
        required
        :error="errors.name"
      >
        <TextInput
          :id="f.id"
          v-model="form.name"
          :placeholder="t('species.editor.namePlaceholder')"
          :invalid="f.invalid"
          :aria-describedby="f.describedby"
          :aria-required="f.required || undefined"
        />
      </FormField>
      <FormField
        v-slot="f"
        :label="t('species.editor.summary')"
        name="summary"
        :hint="t('species.editor.summaryHint')"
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
        v-slot="f"
        :label="t('species.editor.creatureType')"
        name="creatureType"
        :hint="t('species.editor.creatureTypeHint')"
      >
        <SelectInput
          :id="f.id"
          v-model="form.creatureType"
          :options="creatureTypeOptions"
          :aria-describedby="f.describedby"
        />
      </FormField>
      <FormField
        :label="t('species.editor.status')"
        name="status"
        :hint="inLibrary() ? t('campaigns.library.statusHint') : t('species.editor.statusHint')"
      >
        <SegmentedControl
          v-model="form.status"
          :options="statusOptions"
          :label="t('species.editor.status')"
        />
      </FormField>
      <LibraryRulesetsField v-model="form.rulesetIds" />
      <ToggleSwitch
        v-if="!inLibrary()"
        v-model="form.releasedToPlayers"
        :label="t('species.editor.release')"
        :description="t('species.editor.releaseHint')"
      />
    </template>

    <FormField
      v-else
      v-slot="f"
      :label="t('species.editor.description')"
      name="description"
      :hint="t('species.editor.descriptionHint')"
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
