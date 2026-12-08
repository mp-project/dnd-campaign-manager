<script setup lang="ts">
/** Further text sections of a species (names, culture, appearance …), each with a title and formatted text. */
import BaseButton from "@/components/base/BaseButton.vue";
import FormField from "@/components/base/FormField.vue";
import IconButton from "@/components/base/IconButton.vue";
import TextInput from "@/components/base/TextInput.vue";
import RichTextEditor from "@/components/editor/RichTextEditor.vue";

import { blankSection, type SpeciesErrors, type SpeciesForm } from "../speciesEditing";
import { useSpeciesI18n } from "../i18n";

const form = defineModel<SpeciesForm>("form", { required: true });
const props = defineProps<{ errors: SpeciesErrors; partErrors: Record<string, string> }>();

const { t } = useSpeciesI18n();
const error = (path: string) => props.partErrors[path] ?? "";
</script>

<template>
  <div class="flex flex-col gap-3">
    <p class="meta">
      {{ t("species.editor.sectionsHint") }}
    </p>
    <p
      v-if="errors.textSections && !Object.keys(partErrors).some((path) => path.startsWith('textSections.'))"
      class="text-danger"
      role="alert"
    >
      {{ errors.textSections }}
    </p>
    <p
      v-if="!form.textSections.length"
      class="text-ink-2"
    >
      {{ t("species.editor.noSections") }}
    </p>
    <fieldset
      v-for="(row, index) in form.textSections"
      :key="row.key"
      class="card-sunk flex flex-col gap-4 p-4"
    >
      <legend class="sr-only">
        {{ t("species.editor.sectionN", { n: index + 1 }) }}
      </legend>
      <div class="flex items-start gap-3">
        <FormField
          v-slot="f"
          :label="t('species.editor.sectionTitle')"
          required
          :error="error(`textSections.${index}.title`)"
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
          :label="t('species.editor.removeSection', { n: index + 1 })"
          @click="form.textSections.splice(index, 1)"
        />
      </div>
      <FormField
        v-slot="f"
        :label="t('species.editor.sectionContent')"
        required
        :error="error(`textSections.${index}.content`)"
      >
        <RichTextEditor
          :id="f.id"
          v-model="row.content"
          :invalid="f.invalid"
        />
      </FormField>
    </fieldset>
    <div>
      <BaseButton
        icon="aktion-hinzufuegen"
        :disabled="form.textSections.length >= 50"
        @click="form.textSections = [...form.textSections, blankSection(form.textSections)]"
      >
        {{ t("species.editor.addSection") }}
      </BaseButton>
    </div>
  </div>
</template>
