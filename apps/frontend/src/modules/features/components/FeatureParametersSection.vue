<script setup lang="ts">
/**
 * Parameters: values content granting the feature sets (a die, a distance, a number, chosen
 * content …), each with a key formulas name (`param.<key>`), whether a grant must set it, and a
 * default. Renaming a key carries the formulas along.
 */
import { computed } from "vue";

import BaseButton from "@/components/base/BaseButton.vue";
import CheckBox from "@/components/base/CheckBox.vue";
import FormField from "@/components/base/FormField.vue";
import IconButton from "@/components/base/IconButton.vue";
import SelectInput from "@/components/base/SelectInput.vue";
import TextInput from "@/components/base/TextInput.vue";
import { useAppI18n } from "@/core/i18n";

import type { FeatureForm } from "../featureEditing";
import { blankParameter, blankValue, PARAMETER_TYPES, type ParameterRow, type ParameterType, keyRenamer, renameVariable } from "../featureParts";
import TypedValueInput from "./TypedValueInput.vue";

const form = defineModel<FeatureForm>("form", { required: true });
const props = defineProps<{ campaignId: string; partErrors: Record<string, string> }>();

const { t } = useAppI18n();
const error = (path: string) => props.partErrors[path] ?? "";
// i18n-dynamic: features.editor.valueTypes.*
const typeOptions = computed(() => PARAMETER_TYPES.map((value) => ({ value, label: t(`features.editor.valueTypes.${value}`) })));

const rename = keyRenamer<ParameterRow>(
  () => form.value.parameters,
  (from, to) => renameVariable(form.value, `param.${from}`, `param.${to}`),
);

function changeType(row: ParameterRow, type: ParameterType): void {
  row.valueType = type;
  row.value = blankValue();
}
</script>

<template>
  <div class="flex flex-col gap-3">
    <p class="meta">
      {{ t("features.editor.parametersHint") }}
    </p>
    <p
      v-if="!form.parameters.length"
      class="text-ink-2"
    >
      {{ t("features.editor.noParameters") }}
    </p>
    <fieldset
      v-for="(row, index) in form.parameters"
      :key="index"
      class="card-sunk flex flex-col gap-4 p-4"
    >
      <legend class="sr-only">
        {{ t("features.editor.parameterN", { n: index + 1 }) }}
      </legend>
      <div class="flex items-start gap-3">
        <div class="grid min-w-0 flex-1 gap-4 md:grid-cols-2">
          <FormField
            v-slot="f"
            :label="t('features.editor.key')"
            :hint="t('features.editor.parameterKeyHint', { key: `param.${row.key}` })"
            required
            :error="error(`parameters.${index}.key`)"
          >
            <TextInput
              :id="f.id"
              :model-value="row.key"
              class="font-mono"
              spellcheck="false"
              :invalid="f.invalid"
              :aria-describedby="f.describedby"
              :aria-required="f.required || undefined"
              @update:model-value="rename(row, String($event))"
            />
          </FormField>
          <FormField
            v-slot="f"
            :label="t('features.editor.valueType')"
          >
            <SelectInput
              :id="f.id"
              :model-value="row.valueType"
              :options="typeOptions"
              @update:model-value="changeType(row, $event as ParameterType)"
            />
          </FormField>
          <FormField
            v-slot="f"
            :label="t('features.editor.defaultValue')"
            :hint="t('features.editor.defaultValueHint')"
            :error="error(`parameters.${index}.value`)"
          >
            <TypedValueInput
              :id="f.id"
              v-model="row.value"
              :value-type="row.valueType"
              :campaign-id="campaignId"
              optional
              :invalid="f.invalid"
              :describedby="f.describedby"
            />
          </FormField>
          <div class="flex items-end pb-2">
            <CheckBox
              v-model="row.required"
              :label="t('features.editor.parameterRequired')"
            />
          </div>
        </div>
        <IconButton
          icon="aktion-loeschen"
          size="sm"
          class="mt-7"
          :label="t('features.editor.removeParameter', { n: index + 1 })"
          @click="form.parameters.splice(index, 1)"
        />
      </div>
    </fieldset>
    <div>
      <BaseButton
        icon="aktion-hinzufuegen"
        :disabled="form.parameters.length >= 50"
        @click="form.parameters.push(blankParameter(form.parameters))"
      >
        {{ t("features.editor.addParameter") }}
      </BaseButton>
    </div>
  </div>
</template>
