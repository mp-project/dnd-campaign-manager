<script setup lang="ts">
/**
 * Resources: uses the feature counts (Ki points, uses per rest), each with a key formulas name
 * (`resource.<key>.max`), a name, its maximum as a formula and when it comes back. Renaming a key
 * carries costs, effects and formulas along.
 */
import { computed } from "vue";

import BaseButton from "@/components/base/BaseButton.vue";
import FormField from "@/components/base/FormField.vue";
import IconButton from "@/components/base/IconButton.vue";
import SelectInput from "@/components/base/SelectInput.vue";
import TextInput from "@/components/base/TextInput.vue";
import { useAppI18n } from "@/core/i18n";

import type { FeatureForm } from "../featureEditing";
import { blankResource, RECOVERIES, keyRenamer, renameVariable, type ResourceRow, vocabularyOf } from "../featureParts";
import FormulaInput from "./FormulaInput.vue";

const form = defineModel<FeatureForm>("form", { required: true });
const props = defineProps<{ partErrors: Record<string, string> }>();

const { t } = useAppI18n();
const error = (path: string) => props.partErrors[path] ?? "";
// i18n-dynamic: features.editor.recoveries.*
const recoveryOptions = computed(() => RECOVERIES.map((value) => ({ value, label: t(`features.editor.recoveries.${value}`) })));
const vocabulary = computed(() => vocabularyOf(form.value));
/** A maximum can't count resources. */
const variables = computed(() => [...vocabulary.value.base]);

const rename = keyRenamer<ResourceRow>(
  () => form.value.resources,
  (from, to) => {
    renameVariable(form.value, `resource.${from}.max`, `resource.${to}.max`);
    for (const activation of form.value.activations) for (const cost of activation.costs) if (cost.resourceKey === from) cost.resourceKey = to;
    for (const effect of form.value.effects) if (effect.resourceKey === from) effect.resourceKey = to;
  },
);
</script>

<template>
  <div class="flex flex-col gap-3">
    <p class="meta">
      {{ t("features.editor.resourcesHint") }}
    </p>
    <p
      v-if="!form.resources.length"
      class="text-ink-2"
    >
      {{ t("features.editor.noResources") }}
    </p>
    <fieldset
      v-for="(row, index) in form.resources"
      :key="index"
      class="card-sunk flex flex-col gap-4 p-4"
    >
      <legend class="sr-only">
        {{ t("features.editor.resourceN", { n: index + 1 }) }}
      </legend>
      <div class="flex items-start gap-3">
        <div class="grid min-w-0 flex-1 gap-4 md:grid-cols-2">
          <FormField
            v-slot="f"
            :label="t('features.editor.resourceName')"
            required
            :error="error(`resources.${index}.name`)"
          >
            <TextInput
              :id="f.id"
              v-model="row.name"
              :invalid="f.invalid"
              :aria-describedby="f.describedby"
              :aria-required="f.required || undefined"
            />
          </FormField>
          <FormField
            v-slot="f"
            :label="t('features.editor.key')"
            :hint="t('features.editor.resourceKeyHint', { key: `resource.${row.key}.max` })"
            required
            :error="error(`resources.${index}.key`)"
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
            :label="t('features.editor.maximum')"
            :hint="t('features.editor.formulaHint')"
            required
            :error="error(`resources.${index}.maximum`)"
          >
            <FormulaInput
              :id="f.id"
              v-model="row.maximum"
              :variables="variables"
              :option-names="vocabulary.names"
              :invalid="f.invalid"
              :describedby="f.describedby"
            />
          </FormField>
          <FormField
            v-slot="f"
            :label="t('features.editor.recovery')"
          >
            <SelectInput
              :id="f.id"
              v-model="row.recovery"
              :options="recoveryOptions"
            />
          </FormField>
        </div>
        <IconButton
          icon="aktion-loeschen"
          size="sm"
          class="mt-7"
          :label="t('features.editor.removeResource', { n: index + 1 })"
          @click="form.resources.splice(index, 1)"
        />
      </div>
    </fieldset>
    <div>
      <BaseButton
        icon="aktion-hinzufuegen"
        :disabled="form.resources.length >= 50"
        @click="form.resources.push(blankResource(form.resources))"
      >
        {{ t("features.editor.addResource") }}
      </BaseButton>
    </div>
  </div>
</template>
