<script setup lang="ts">
/**
 * Choosing a licence: which one (what it allows as hint) and, where it demands a name, whom to
 * name. `codes` limits the choice (`OWN_LICENSE_CODES` for one's own work).
 */
import { computed } from "vue";

import FormField from "@/components/base/FormField.vue";
import SelectInput from "@/components/base/SelectInput.vue";
import TextArea from "@/components/base/TextArea.vue";
import { isSrdLicense, LICENSE_CODES, type LicenseCode, needsAttribution } from "@/core/content/license";
import { useAppI18n } from "@/core/i18n";

const code = defineModel<LicenseCode | "">("code", { required: true });
const attribution = defineModel<string>("attribution", { required: true });
const props = withDefaults(
  defineProps<{
    codes?: readonly LicenseCode[];
    label?: string;
    /** What the choice is for, shown until one is chosen. */
    hint?: string;
    required?: boolean;
    codeError?: string;
    attributionError?: string;
  }>(),
  { codes: () => LICENSE_CODES, label: undefined, hint: undefined, codeError: undefined, attributionError: undefined },
);

// i18n-dynamic: common.license.names.*, common.license.allows.*
const { t } = useAppI18n();
const allows = computed(() => (code.value ? t(`common.license.allows.${code.value}`) : props.hint));
</script>

<template>
  <div class="grid gap-5">
    <FormField
      v-slot="field"
      name="license"
      :label="label ?? t('common.license.label')"
      :hint="allows"
      :error="codeError"
      :required="required"
    >
      <SelectInput
        :id="field.id"
        v-model="code"
        :options="codes.map((value) => ({ value, label: t(`common.license.names.${value}`) }))"
        :placeholder="t('common.license.choose')"
        :invalid="field.invalid"
        :aria-describedby="field.describedby"
        :aria-required="field.required"
      />
    </FormField>
    <FormField
      v-if="code && !isSrdLicense(code)"
      v-slot="field"
      name="attribution"
      :label="t(code === 'OTHER' ? 'common.license.terms' : 'common.license.attribution')"
      :hint="t(code === 'OTHER' ? 'common.license.termsHint' : 'common.license.attributionHint')"
      :error="attributionError"
      :required="needsAttribution(code)"
    >
      <TextArea
        :id="field.id"
        v-model="attribution"
        :rows="2"
        maxlength="1000"
        :invalid="field.invalid"
        :aria-describedby="field.describedby"
        :aria-required="field.required"
      />
    </FormField>
  </div>
</template>
