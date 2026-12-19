<script setup lang="ts">
/**
 * Activations: how the feature is used (action, bonus action, reaction with its trigger …), how
 * long it lasts, whether it needs concentration and what it costs (uses of a resource, a spell
 * slot …, amounts as formulas). Effects name the activation they belong to.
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
import {
  ACTIVATION_TYPES,
  blankActivation,
  blankCost,
  COST_TYPES,
  COUNTED_DURATIONS,
  type CostRow,
  DURATION_UNITS,
  vocabularyOf,
} from "../featureParts";
import FormulaInput from "./FormulaInput.vue";

const form = defineModel<FeatureForm>("form", { required: true });
const props = defineProps<{ partErrors: Record<string, string> }>();

const { t } = useAppI18n();
const error = (path: string) => props.partErrors[path] ?? "";
// i18n-dynamic: features.editor.activationTypes.*, features.editor.durations.*, features.editor.costTypes.*
const typeOptions = computed(() => ACTIVATION_TYPES.map((value) => ({ value, label: t(`features.editor.activationTypes.${value}`) })));
const durationOptions = computed(() => [
  { value: "", label: t("features.editor.noDuration") },
  ...DURATION_UNITS.map((value) => ({ value, label: t(`features.editor.durations.${value}`) })),
]);
const costOptions = computed(() => COST_TYPES.map((value) => ({ value, label: t(`features.editor.costTypes.${value}`) })));
const resourceOptions = computed(() => form.value.resources.map((resource) => ({ value: resource.key, label: resource.name.trim() || resource.key })));
const vocabulary = computed(() => vocabularyOf(form.value));
const variables = computed(() => [...vocabulary.value.values]);

function changeCostType(cost: CostRow, type: CostRow["costType"]): void {
  cost.costType = type;
  cost.resourceKey = type === "RESOURCE" ? (form.value.resources[0]?.key ?? "") : "";
}

function remove(index: number): void {
  const key = form.value.activations[index]?.key;
  form.value.activations.splice(index, 1);
  // Its effects then always apply.
  for (const effect of form.value.effects) if (effect.activationKey === key) effect.activationKey = "";
}
</script>

<template>
  <div class="flex flex-col gap-3">
    <p class="meta">
      {{ t("features.editor.activationsHint") }}
    </p>
    <p
      v-if="!form.activations.length"
      class="text-ink-2"
    >
      {{ t("features.editor.noActivations") }}
    </p>
    <fieldset
      v-for="(row, index) in form.activations"
      :key="row.key"
      class="card-sunk flex flex-col gap-4 p-4"
    >
      <legend class="sr-only">
        {{ t("features.editor.activationN", { n: index + 1 }) }}
      </legend>
      <div class="flex items-start gap-3">
        <div class="grid min-w-0 flex-1 gap-4 md:grid-cols-2">
          <FormField
            v-slot="f"
            :label="t('features.editor.activationType')"
          >
            <SelectInput
              :id="f.id"
              v-model="row.activationType"
              :options="typeOptions"
            />
          </FormField>
          <FormField
            v-if="row.activationType === 'REACTION'"
            v-slot="f"
            :label="t('features.editor.trigger')"
            :error="error(`activations.${index}.trigger`)"
          >
            <TextInput
              :id="f.id"
              v-model="row.trigger"
              :invalid="f.invalid"
              :aria-describedby="f.describedby"
            />
          </FormField>
          <FormField
            v-slot="f"
            :label="t('features.editor.duration')"
            class="md:col-start-1"
          >
            <SelectInput
              :id="f.id"
              v-model="row.durationUnit"
              :options="durationOptions"
            />
          </FormField>
          <FormField
            v-if="row.durationUnit && COUNTED_DURATIONS.has(row.durationUnit)"
            v-slot="f"
            :label="t('features.editor.durationAmount')"
            :hint="t('features.editor.formulaHint')"
            :error="error(`activations.${index}.durationAmount`)"
          >
            <FormulaInput
              :id="f.id"
              v-model="row.durationAmount"
              :variables="variables"
              :option-names="vocabulary.names"
              :invalid="f.invalid"
              :describedby="f.describedby"
            />
          </FormField>
        </div>
        <IconButton
          icon="aktion-loeschen"
          size="sm"
          class="mt-7"
          :label="t('features.editor.removeActivation', { n: index + 1 })"
          @click="remove(index)"
        />
      </div>
      <CheckBox
        v-model="row.concentration"
        :label="t('features.editor.concentration')"
      />
      <fieldset class="flex flex-col gap-2">
        <legend class="text-sm font-semibold text-ink">
          {{ t("features.editor.costs") }}
        </legend>
        <div
          v-for="(cost, costIndex) in row.costs"
          :key="costIndex"
          class="flex items-start gap-2"
        >
          <div class="grid min-w-0 flex-1 gap-3 md:grid-cols-3">
            <FormField
              v-slot="f"
              :label="t('features.editor.costType')"
            >
              <SelectInput
                :id="f.id"
                :model-value="cost.costType"
                :options="costOptions"
                @update:model-value="changeCostType(cost, $event as CostRow['costType'])"
              />
            </FormField>
            <FormField
              v-if="cost.costType === 'RESOURCE'"
              v-slot="f"
              :label="t('features.editor.resource')"
              :error="error(`activations.${index}.costs.${costIndex}.resourceKey`)"
            >
              <SelectInput
                :id="f.id"
                v-model="cost.resourceKey"
                :options="resourceOptions"
                :placeholder="t('features.editor.chooseResource')"
                :invalid="f.invalid"
                :aria-describedby="f.describedby"
              />
            </FormField>
            <FormField
              v-slot="f"
              :label="t('features.editor.costAmount')"
              :error="error(`activations.${index}.costs.${costIndex}.amount`)"
            >
              <FormulaInput
                :id="f.id"
                v-model="cost.amount"
                :variables="variables"
                :option-names="vocabulary.names"
                :invalid="f.invalid"
                :describedby="f.describedby"
              />
            </FormField>
          </div>
          <IconButton
            icon="aktion-loeschen"
            size="sm"
            class="mt-7"
            :label="t('features.editor.removeCost', { n: costIndex + 1 })"
            @click="row.costs.splice(costIndex, 1)"
          />
        </div>
        <div>
          <BaseButton
            icon="aktion-hinzufuegen"
            size="sm"
            :disabled="row.costs.length >= 10"
            @click="row.costs.push(blankCost(form.resources))"
          >
            {{ t("features.editor.addCost") }}
          </BaseButton>
        </div>
      </fieldset>
    </fieldset>
    <div>
      <BaseButton
        icon="aktion-hinzufuegen"
        :disabled="form.activations.length >= 50"
        @click="form.activations.push(blankActivation(form.activations))"
      >
        {{ t("features.editor.addActivation") }}
      </BaseButton>
    </div>
  </div>
</template>
