<script setup lang="ts">
/**
 * One feature an item grants: the feature (chosen from the catalog, with a warning when it can't
 * be followed any longer), whether it is granted, upgrades or replaces another one, when it works,
 * and the values of its parameters: fixed, or taken from the character for numbers. Parameters of
 * kinds the editor can't set yet (dice, distances, content) keep their stored value.
 */
import { useQuery } from "@tanstack/vue-query";
import { computed } from "vue";

import FormField from "@/components/base/FormField.vue";
import IconButton from "@/components/base/IconButton.vue";
import SegmentedControl from "@/components/base/SegmentedControl.vue";
import SelectInput from "@/components/base/SelectInput.vue";
import TextInput from "@/components/base/TextInput.vue";
import ToggleSwitch from "@/components/base/ToggleSwitch.vue";
import { useAppI18n } from "@/core/i18n";
import { ABILITIES } from "@/core/rules/vocabulary";
import ContentReferenceInput from "@/modules/search/components/ContentReferenceInput.vue";

import { BINDING_CONTEXT_KEYS, type BindingRow, GRANT_OPERATIONS, type GrantRow, PASSIVE_ACTIVATIONS } from "../itemParts";
import { catalogFeatureQuery } from "../queries";

const row = defineModel<GrantRow>({ required: true });
const props = defineProps<{
  campaignId: string;
  index: number;
  /** Errors at the rows' fields, by path (`featureGrants.0.featureAssetId`). */
  errors: Record<string, string>;
}>();
const emit = defineEmits<{ remove: [] }>();

const { t } = useAppI18n();
// i18n-dynamic: items.parts.operations.*, items.parts.activations.*, items.parts.bindingSources.*
const options = <V extends string>(values: readonly V[], prefix: string) =>
  values.map((value) => ({ value, label: t(`${prefix}.${value}` as never) }));
const error = (field: string) => props.errors[`featureGrants.${props.index}.${field}`] ?? "";
const fieldId = (field: string) => `grant-${row.value.key}-${field}`;

const feature = useQuery(
  computed(() => ({
    ...catalogFeatureQuery(props.campaignId, row.value.featureAssetId ?? ""),
    enabled: !!row.value.featureAssetId,
  })),
);
type Parameter = { key: string; valueType: string; required: boolean };
const parameters = computed<Parameter[]>(() => (feature.data.value?.parameters ?? []) as Parameter[]);

const NUMBERS = new Set(["INTEGER", "DECIMAL"]);
const contextOptions = computed(() =>
  BINDING_CONTEXT_KEYS.map((key) => {
    const [, ability, modifier] = key.split(".");
    if (key === "level.character") return { value: key, label: t("items.parts.contexts.level") };
    if (key === "proficiencyBonus") return { value: key, label: t("items.parts.contexts.proficiencyBonus") };
    const name = t(`common.rules.abilities.${ability as (typeof ABILITIES)[number]}`);
    return { value: key, label: modifier ? t("items.parts.contexts.abilityModifier", { ability: name }) : t("items.parts.contexts.ability", { ability: name }) };
  }),
);

function bindingOf(parameter: Parameter): BindingRow | undefined {
  return row.value.bindings.find((binding) => binding.parameterKey === parameter.key);
}

/** Sets a parameter's binding; an emptied optional one is dropped (the feature's default applies). */
function bind(parameter: Parameter, change: Partial<BindingRow>): void {
  const current = bindingOf(parameter);
  const kind: BindingRow["kind"] = NUMBERS.has(parameter.valueType) ? "NUMBER" : parameter.valueType === "BOOLEAN" ? "BOOLEAN" : "TEXT";
  const next: BindingRow = { parameterKey: parameter.key, source: "STATIC", kind, text: "", flag: false, raw: null, contextKey: "", ...current, ...change };
  const empty = next.source === "STATIC" && next.kind !== "BOOLEAN" && !next.text.trim();
  const rest = row.value.bindings.filter((binding) => binding.parameterKey !== parameter.key);
  row.value.bindings = empty && !parameter.required ? rest : [...rest, next];
}

const editable = (parameter: Parameter) => NUMBERS.has(parameter.valueType) || parameter.valueType === "BOOLEAN" || parameter.valueType === "TEXT";

/** Another feature means other parameters: the old bindings go. */
function chooseFeature(id: string | null): void {
  if (id === row.value.featureAssetId) return;
  row.value.featureAssetId = id;
  row.value.bindings = [];
}
</script>

<template>
  <fieldset class="card-sunk flex flex-col gap-4 p-4">
    <legend class="sr-only">
      {{ t("items.parts.featureN", { n: index + 1 }) }}
    </legend>
    <div class="flex items-start gap-3">
      <FormField
        :label="t('items.parts.feature')"
        required
        :error="error('featureAssetId')"
        class="min-w-0 flex-1"
      >
        <ContentReferenceInput
          :id="fieldId('feature')"
          :model-value="row.featureAssetId"
          :campaign-id="campaignId"
          :types="['FEATURE']"
          icon="nav-talente"
          :hint="t('items.parts.featureSearch')"
          :invalid="!!error('featureAssetId')"
          @update:model-value="chooseFeature"
        />
      </FormField>
      <IconButton
        icon="aktion-loeschen"
        size="sm"
        class="mt-7"
        :label="t('items.parts.removeFeature', { n: index + 1 })"
        @click="emit('remove')"
      />
    </div>
    <div class="grid gap-4 md:grid-cols-2">
      <FormField
        v-slot="f"
        :label="t('items.parts.operation')"
      >
        <SelectInput
          :id="f.id"
          v-model="row.operation"
          :options="options(GRANT_OPERATIONS, 'items.parts.operations')"
        />
      </FormField>
      <FormField
        v-slot="f"
        :label="t('items.parts.activation')"
        :error="error('activation')"
      >
        <SelectInput
          :id="f.id"
          v-model="row.activation"
          :options="options(PASSIVE_ACTIVATIONS, 'items.parts.activations')"
          :invalid="f.invalid"
          :aria-describedby="f.describedby"
        />
      </FormField>
    </div>
    <FormField
      v-if="row.operation !== 'GRANT'"
      :label="t('items.parts.target')"
      required
      :error="error('targetFeatureAssetId')"
    >
      <ContentReferenceInput
        :id="fieldId('target')"
        v-model="row.targetFeatureAssetId"
        :campaign-id="campaignId"
        :types="['FEATURE']"
        icon="nav-talente"
        :hint="t('items.parts.featureSearch')"
        :exclude="row.featureAssetId ? [row.featureAssetId] : []"
        :invalid="!!error('targetFeatureAssetId')"
      />
    </FormField>

    <section
      v-if="row.featureAssetId && (parameters.length || feature.isPending.value)"
      class="flex flex-col gap-3"
      :aria-label="t('items.parts.parameters')"
    >
      <p class="eyebrow">
        {{ t("items.parts.parameters") }}
      </p>
      <p
        v-if="error('bindings')"
        class="text-danger"
      >
        {{ error("bindings") }}
      </p>
      <p
        v-if="feature.isPending.value"
        class="meta"
      >
        {{ t("items.parts.parametersLoading") }}
      </p>
      <div
        v-for="parameter in parameters"
        :key="parameter.key"
        class="grid gap-3 md:grid-cols-[minmax(0,1fr)_minmax(0,2fr)] md:items-start"
      >
        <p class="pt-2 font-semibold text-heading">
          <code>{{ parameter.key }}</code>
          <span
            v-if="parameter.required"
            class="text-danger"
            aria-hidden="true"
          > *</span>
        </p>
        <div class="flex flex-col gap-2">
          <template v-if="editable(parameter)">
            <SegmentedControl
              v-if="NUMBERS.has(parameter.valueType)"
              :model-value="bindingOf(parameter)?.source ?? 'STATIC'"
              :options="options(['STATIC', 'CONTEXT'] as const, 'items.parts.bindingSources')"
              :label="parameter.key"
              @update:model-value="bind(parameter, { source: $event as BindingRow['source'] })"
            />
            <SelectInput
              v-if="bindingOf(parameter)?.source === 'CONTEXT'"
              :id="fieldId(`param-${parameter.key}`)"
              :model-value="bindingOf(parameter)?.contextKey ?? ''"
              :options="contextOptions"
              :placeholder="t('items.parts.contextKey')"
              :aria-label="`${parameter.key}: ${t('items.parts.contextKey')}`"
              :invalid="!!error(`bindings.${row.bindings.indexOf(bindingOf(parameter)!)}`)"
              @update:model-value="bind(parameter, { contextKey: $event ?? '' })"
            />
            <ToggleSwitch
              v-else-if="parameter.valueType === 'BOOLEAN'"
              :model-value="bindingOf(parameter)?.flag ?? false"
              :label="parameter.key"
              @update:model-value="bind(parameter, { flag: $event })"
            />
            <TextInput
              v-else
              :id="fieldId(`param-${parameter.key}`)"
              :model-value="bindingOf(parameter)?.text ?? ''"
              :inputmode="NUMBERS.has(parameter.valueType) ? 'decimal' : 'text'"
              :aria-label="parameter.key"
              :invalid="!!bindingOf(parameter) && !!error(`bindings.${row.bindings.indexOf(bindingOf(parameter)!)}`)"
              @update:model-value="bind(parameter, { text: String($event ?? '') })"
            />
          </template>
          <p
            v-else
            class="meta pt-2"
          >
            {{ bindingOf(parameter) ? t("items.parts.rawBinding") : t("items.parts.noBindingEditor") }}
          </p>
          <p
            v-if="bindingOf(parameter) && error(`bindings.${row.bindings.indexOf(bindingOf(parameter)!)}`)"
            class="text-danger"
          >
            {{ error(`bindings.${row.bindings.indexOf(bindingOf(parameter)!)}`) }}
          </p>
        </div>
      </div>
    </section>
  </fieldset>
</template>
