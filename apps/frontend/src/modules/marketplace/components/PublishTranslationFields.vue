<script setup lang="ts">
/**
 * A further language of a package: a checkbox „Auch auf Englisch beschreiben“ and, while ticked,
 * title, summary and page text in that language. Unticking drops the translation.
 */
import { computed } from "vue";

import CheckBox from "@/components/base/CheckBox.vue";
import FormField from "@/components/base/FormField.vue";
import TextInput from "@/components/base/TextInput.vue";
import RichTextEditor from "@/components/editor/RichTextEditor.vue";
import { useAppI18n } from "@/core/i18n";

import type { PackageLanguage } from "../api";
import type { PublishErrors, PublishForm } from "../publishing";

const form = defineModel<PublishForm>("form", { required: true });
const props = defineProps<{ language: PackageLanguage; errors: PublishErrors }>();

// i18n-dynamic: marketplace.languages.*
const { t } = useAppI18n();

const languageName = computed(() => t(`marketplace.languages.${props.language}`));
const translation = computed(() => form.value.translations[props.language]);
const described = computed({
  get: () => Boolean(translation.value),
  set: (on: boolean) => {
    const others = Object.fromEntries(Object.entries(form.value.translations).filter(([code]) => code !== props.language));

    form.value.translations = on ? { ...others, [props.language]: { title: "", summary: "", description: "" } } : others;
  },
});
const errorOf = (field: "title" | "summary" | "description") => props.errors[`translations.${props.language}.${field}`];
</script>

<template>
  <div class="grid gap-4">
    <CheckBox
      v-model="described"
      :label="t('marketplace.publish.translation.toggle', { language: languageName })"
      :description="t('marketplace.publish.translation.hint')"
    />
    <div
      v-if="translation"
      class="grid gap-5 border-l-2 border-line pl-4"
    >
      <FormField
        v-slot="field"
        :name="`translations.${language}.title`"
        :label="t('marketplace.publish.translation.title', { language: languageName })"
        :error="errorOf('title')"
        required
      >
        <TextInput
          :id="field.id"
          v-model="translation.title"
          maxlength="120"
          :lang="language"
          :invalid="field.invalid"
          :aria-describedby="field.describedby"
          :aria-required="field.required"
        />
      </FormField>
      <FormField
        v-slot="field"
        :name="`translations.${language}.summary`"
        :label="t('marketplace.publish.translation.summary', { language: languageName })"
        :error="errorOf('summary')"
        required
      >
        <TextInput
          :id="field.id"
          v-model="translation.summary"
          maxlength="200"
          :lang="language"
          :invalid="field.invalid"
          :aria-describedby="field.describedby"
          :aria-required="field.required"
        />
      </FormField>
      <FormField
        v-slot="field"
        :name="`translations.${language}.description`"
        :label="t('marketplace.publish.translation.description', { language: languageName })"
        :error="errorOf('description')"
      >
        <RichTextEditor
          :id="field.id"
          v-model="translation.description"
          :invalid="field.invalid"
        />
      </FormField>
    </div>
  </div>
</template>
