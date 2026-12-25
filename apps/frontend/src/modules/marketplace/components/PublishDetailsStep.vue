<script setup lang="ts">
/**
 * Step „Details“ of publishing: what others read in the marketplace (title, summary, text,
 * language, tags) and the same texts in further languages, the licence of the author's own part, the version's name and for a new version what changed, the cover and the order
 * of the content's pictures on the package's page.
 */
import FormField from "@/components/base/FormField.vue";
import SelectInput from "@/components/base/SelectInput.vue";
import TextArea from "@/components/base/TextArea.vue";
import TextInput from "@/components/base/TextInput.vue";
import LicenseFields from "@/components/content/LicenseFields.vue";
import RichTextEditor from "@/components/editor/RichTextEditor.vue";
import { OWN_LICENSE_CODES } from "@/core/content/license";
import { useAppI18n } from "@/core/i18n";

import { PACKAGE_LANGUAGES } from "../model";
import type { PublishErrors, PublishForm } from "../publishing";
import PackageCoverField from "./PackageCoverField.vue";
import PackagePicturesField from "./PackagePicturesField.vue";
import PublishTranslationFields from "./PublishTranslationFields.vue";

const form = defineModel<PublishForm>("form", { required: true });
/** `library`: saving into the own library, which needs no page text, language, tags or cover. */
defineProps<{ errors: PublishErrors; newVersion: boolean; canKeepCover: boolean; library?: boolean }>();

// i18n-dynamic: marketplace.languages.*
const { t } = useAppI18n();
</script>

<template>
  <div class="grid gap-5">
    <FormField
      v-slot="field"
      name="title"
      :label="t('marketplace.publish.title')"
      :error="errors.title"
      required
    >
      <TextInput
        :id="field.id"
        v-model="form.title"
        maxlength="120"
        :invalid="field.invalid"
        :aria-describedby="field.describedby"
        :aria-required="field.required"
      />
    </FormField>
    <FormField
      v-slot="field"
      name="summary"
      :label="t('marketplace.publish.summary')"
      :hint="library ? t('marketplace.library.summaryHint') : t('marketplace.publish.summaryHint')"
      :error="errors.summary"
      required
    >
      <TextInput
        :id="field.id"
        v-model="form.summary"
        maxlength="200"
        :invalid="field.invalid"
        :aria-describedby="field.describedby"
        :aria-required="field.required"
      />
    </FormField>
    <FormField
      v-if="!library"
      v-slot="field"
      name="description"
      :label="t('marketplace.publish.description')"
      :hint="t('marketplace.publish.descriptionHint')"
      :error="errors.description"
    >
      <RichTextEditor
        :id="field.id"
        v-model="form.description"
        :invalid="field.invalid"
      />
    </FormField>
    <div
      v-if="!library"
      class="grid gap-5 md:grid-cols-2"
    >
      <FormField
        v-slot="field"
        name="language"
        :label="t('marketplace.publish.language')"
        required
      >
        <SelectInput
          :id="field.id"
          v-model="form.language"
          :options="PACKAGE_LANGUAGES.map((language) => ({ value: language, label: t(`marketplace.languages.${language}`) }))"
          :aria-describedby="field.describedby"
        />
      </FormField>
      <FormField
        v-slot="field"
        name="tags"
        :label="t('marketplace.publish.tags')"
        :hint="t('marketplace.publish.tagsHint')"
        :error="errors.tags"
      >
        <TextInput
          :id="field.id"
          v-model="form.tags"
          :invalid="field.invalid"
          :aria-describedby="field.describedby"
        />
      </FormField>
    </div>
    <template v-if="!library">
      <PublishTranslationFields
        v-for="language in PACKAGE_LANGUAGES.filter((code) => code !== form.language)"
        :key="language"
        v-model:form="form"
        :language="language"
        :errors="errors"
      />
    </template>
    <LicenseFields
      v-if="!library"
      v-model:code="form.license"
      v-model:attribution="form.attribution"
      :codes="OWN_LICENSE_CODES"
      :label="t('marketplace.publish.license')"
      :hint="t('marketplace.publish.licenseHint')"
      :code-error="errors.license"
      :attribution-error="errors.attribution"
      required
    />
    <FormField
      v-slot="field"
      name="label"
      :label="t('marketplace.publish.label')"
      :hint="t('marketplace.publish.labelHint')"
      :error="errors.label"
      required
    >
      <TextInput
        :id="field.id"
        v-model="form.label"
        maxlength="20"
        class="max-w-48"
        :invalid="field.invalid"
        :aria-describedby="field.describedby"
        :aria-required="field.required"
      />
    </FormField>
    <FormField
      v-if="newVersion"
      v-slot="field"
      name="changelog"
      :label="t('marketplace.publish.changelog')"
      :hint="t('marketplace.publish.changelogHint')"
      :error="errors.changelog"
    >
      <TextArea
        :id="field.id"
        v-model="form.changelog"
        :rows="4"
        maxlength="4000"
        :invalid="field.invalid"
        :aria-describedby="field.describedby"
      />
    </FormField>
    <FormField
      v-if="!library"
      name="cover"
      :label="t('marketplace.publish.cover')"
    >
      <PackageCoverField
        v-model="form.cover"
        :campaign-id="form.campaignId"
        :can-keep="canKeepCover"
        :error="errors.cover"
      />
    </FormField>
    <FormField
      v-if="!library && form.kind === 'CONTENT' && form.campaignId"
      :label="t('marketplace.publish.pictures.label')"
      :hint="t('marketplace.publish.pictures.hint')"
    >
      <PackagePicturesField
        v-model="form.pictures"
        :campaign-id="form.campaignId"
        :asset-ids="form.assetIds"
      />
    </FormField>
  </div>
</template>
