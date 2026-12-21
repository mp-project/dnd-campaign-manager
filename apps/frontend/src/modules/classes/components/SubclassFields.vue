<script setup lang="ts">
/**
 * The plain fields of a subclass, one part per section of its editor: `basics` (name, summary,
 * status, release, with the class it belongs to and the level it is chosen at) and `text`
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

import type { SubclassClass, SubclassErrorField, SubclassForm } from "../subclassEditing";

const form = defineModel<SubclassForm>("form", { required: true });
defineProps<{ errors: Record<SubclassErrorField, string>; part: "basics" | "text"; base: SubclassClass }>();

const { t } = useAppI18n();
const { inLibrary } = useLibraryRulesets();
const statusOptions = computed(() => [
  { value: "ACTIVE" as const, label: t("common.status.ACTIVE") },
  { value: "DRAFT" as const, label: t("common.status.DRAFT") },
]);
</script>

<template>
  <div class="flex flex-col gap-5">
    <template v-if="part === 'basics'">
      <p class="meta">
        {{ t("classes.subclasses.editor.ofClass", { name: base.name, level: base.selectionLevel }) }}
      </p>
      <FormField
        v-slot="f"
        :label="t('classes.editor.name')"
        name="name"
        required
        :error="errors.name"
      >
        <TextInput
          :id="f.id"
          v-model="form.name"
          :placeholder="t('classes.subclasses.editor.namePlaceholder')"
          :invalid="f.invalid"
          :aria-describedby="f.describedby"
          :aria-required="f.required || undefined"
        />
      </FormField>
      <FormField
        v-slot="f"
        :label="t('classes.editor.summary')"
        name="summary"
        :hint="t('classes.editor.summaryHint')"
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
        :label="t('classes.editor.status')"
        name="status"
        :hint="inLibrary() ? t('campaigns.library.statusHint') : t('classes.editor.statusHint')"
      >
        <SegmentedControl
          v-model="form.status"
          :options="statusOptions"
          :label="t('classes.editor.status')"
        />
      </FormField>
      <ToggleSwitch
        v-if="!inLibrary()"
        v-model="form.releasedToPlayers"
        :label="t('classes.editor.release')"
        :description="t('classes.subclasses.editor.releaseHint')"
      />
    </template>

    <FormField
      v-else
      v-slot="f"
      :label="t('classes.editor.description')"
      name="description"
      :hint="t('classes.editor.descriptionHint')"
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
