<script setup lang="ts">
/**
 * The plain fields of a spell list, one part per editor section: `basics` (name, summary, status,
 * release) and `text` (description).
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

import type { SpellListErrors, SpellListForm } from "../spellListEditing";

const form = defineModel<SpellListForm>("form", { required: true });
defineProps<{ errors: SpellListErrors; part: "basics" | "text" }>();

const { t } = useAppI18n();
const { inLibrary } = useLibraryRulesets();
const statusOptions = computed(() => [
  { value: "ACTIVE" as const, label: t("common.status.ACTIVE") },
  { value: "DRAFT" as const, label: t("common.status.DRAFT") },
]);
</script>

<template>
  <div class="flex flex-col gap-4">
    <template v-if="part === 'basics'">
      <FormField
        v-slot="f"
        :label="t('spells.editor.name')"
        name="name"
        required
        :error="errors.name"
      >
        <TextInput
          :id="f.id"
          v-model="form.name"
          :placeholder="t('spells.lists.namePlaceholder')"
          :invalid="f.invalid"
          :aria-describedby="f.describedby"
          :aria-required="f.required || undefined"
        />
      </FormField>
      <FormField
        v-slot="f"
        :label="t('spells.editor.summary')"
        name="summary"
        :hint="t('spells.lists.summaryHint')"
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
        :label="t('spells.editor.status')"
        name="status"
        :hint="inLibrary() ? t('campaigns.library.statusHint') : t('spells.lists.statusHint')"
      >
        <SegmentedControl
          v-model="form.status"
          :options="statusOptions"
          :label="t('spells.editor.status')"
        />
      </FormField>
      <LibraryRulesetsField v-model="form.rulesetIds" />
      <ToggleSwitch
        v-if="!inLibrary()"
        v-model="form.releasedToPlayers"
        :label="t('spells.editor.release')"
        :description="t('spells.lists.releaseHint')"
      />
    </template>
    <FormField
      v-else
      v-slot="f"
      :label="t('spells.editor.description')"
      name="description"
      :hint="t('spells.lists.descriptionHint')"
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
