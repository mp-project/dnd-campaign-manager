<script setup lang="ts">
/**
 * Further text sections of a background (customs, contacts, secrets …), each with a title and
 * formatted text; sections marked for the game master never reach players.
 */
import BaseButton from "@/components/base/BaseButton.vue";
import FormField from "@/components/base/FormField.vue";
import IconButton from "@/components/base/IconButton.vue";
import TextInput from "@/components/base/TextInput.vue";
import ToggleSwitch from "@/components/base/ToggleSwitch.vue";
import RichTextEditor from "@/components/editor/RichTextEditor.vue";
import { useAppI18n } from "@/core/i18n";

import type { BackgroundErrors, BackgroundForm } from "../backgroundEditing";
import { blankSection } from "../backgroundParts";

const form = defineModel<BackgroundForm>("form", { required: true });
const props = defineProps<{
  errors: BackgroundErrors;
  partErrors: Record<string, string>;
}>();

const { t } = useAppI18n();
const error = (path: string) => props.partErrors[path] ?? "";
</script>

<template>
  <div class="flex flex-col gap-3">
    <p class="meta">
      {{ t("backgrounds.editor.sectionsHint") }}
    </p>
    <p
      v-if="errors.sections && !Object.keys(partErrors).some((path) => path.startsWith('sections.'))"
      class="text-danger"
    >
      {{ errors.sections }}
    </p>
    <p
      v-if="!form.sections.length"
      class="text-ink-2"
    >
      {{ t("backgrounds.editor.noSections") }}
    </p>
    <fieldset
      v-for="(row, index) in form.sections"
      :key="row.key"
      class="card-sunk flex flex-col gap-4 p-4"
    >
      <legend class="sr-only">
        {{ t("backgrounds.editor.sectionN", { n: index + 1 }) }}
      </legend>
      <div class="flex items-start gap-3">
        <FormField
          v-slot="f"
          :label="t('backgrounds.editor.sectionTitle')"
          required
          :error="error(`sections.${index}.title`)"
          class="min-w-0 flex-1"
        >
          <TextInput
            :id="f.id"
            v-model="row.title"
            :invalid="f.invalid"
            :aria-describedby="f.describedby"
            :aria-required="f.required || undefined"
          />
        </FormField>
        <IconButton
          icon="aktion-loeschen"
          size="sm"
          class="mt-7"
          :label="t('backgrounds.editor.removeSection', { n: index + 1 })"
          @click="form.sections.splice(index, 1)"
        />
      </div>
      <FormField
        v-slot="f"
        :label="t('backgrounds.editor.sectionContent')"
        required
        :error="error(`sections.${index}.content`)"
      >
        <RichTextEditor
          :id="f.id"
          v-model="row.content"
          :invalid="f.invalid"
        />
      </FormField>
      <ToggleSwitch
        v-model="row.gmOnly"
        :label="t('backgrounds.editor.gmOnly')"
        :description="t('backgrounds.editor.gmOnlyHint')"
      />
    </fieldset>
    <div>
      <BaseButton
        icon="aktion-hinzufuegen"
        :disabled="form.sections.length >= 30"
        @click="form.sections = [...form.sections, blankSection(form.sections)]"
      >
        {{ t("backgrounds.editor.addSection") }}
      </BaseButton>
    </div>
  </div>
</template>
