<script setup lang="ts">
/**
 * One feature that content grants (items, feats …): the feature (chosen from the catalog, with a
 * warning when it can't be followed any longer), whether it is granted, upgrades or replaces
 * another one, and the values of its parameters: fixed, taken from the character for numbers, or
 * (with `choices`) the answer to one of the content's choices. Parameters of kinds the editor
 * can't set yet (dice, distances, content) keep their stored value. The slot `options` holds what
 * only the content has (an item's activation), beside the kind of grant.
 */
import { useQuery } from "@tanstack/vue-query";
import { computed, ref } from "vue";

import FormField from "@/components/base/FormField.vue";
import IconButton from "@/components/base/IconButton.vue";
import SegmentedControl from "@/components/base/SegmentedControl.vue";
import SelectInput from "@/components/base/SelectInput.vue";
import TextInput from "@/components/base/TextInput.vue";
import ToggleSwitch from "@/components/base/ToggleSwitch.vue";
import { useAppI18n } from "@/core/i18n";
import { useCan } from "@/core/permissions/useCan";
import { ABILITIES } from "@/core/rules/vocabulary";
import ContentReferenceInput from "@/modules/search/components/ContentReferenceInput.vue";

import { BINDING_CONTEXT_KEYS, type BindingRow, GRANT_OPERATIONS, type GrantRow } from "../grants";
import { grantedFeatureQuery } from "../queries";
import CreateFeatureDialog from "./CreateFeatureDialog.vue";

const row = defineModel<GrantRow>({ required: true });
const props = defineProps<{
  campaignId: string;
  index: number;
  /** Errors at the rows' fields, by path (`featureGrants.0.featureAssetId`). */
  errors: Record<string, string>;
  /** The content's choices a parameter may take its value from; none: no such source. */
  choices?: readonly { key: string; label: string }[];
  /** Columns of the content's table per level a parameter may take its value from (classes). */
  tracks?: readonly { key: string; label: string; valueType: string }[];
  /** The class level and the level of the granting content are values of the character too (classes, subclasses). */
  classLevels?: boolean;
}>();
const emit = defineEmits<{ remove: [] }>();

/** A new own feature from here (the short editor), chosen at once; only where features may be created. */
const { can } = useCan();
const canCreate = computed(() => can("features.create"));
const creating = ref(false);
const createName = ref("");
function startCreate(term: string): void {
  createName.value = term;
  creating.value = true;
}

const { t } = useAppI18n();
// i18n-dynamic: features.grants.operations.*, features.grants.bindingSources.*
const options = <V extends string>(values: readonly V[], prefix: string) =>
  values.map((value) => ({ value, label: t(`${prefix}.${value}` as never) }));
const error = (field: string) => props.errors[`featureGrants.${props.index}.${field}`] ?? "";
const fieldId = (field: string) => `grant-${row.value.key}-${field}`;

const feature = useQuery(
  computed(() => ({
    ...grantedFeatureQuery(props.campaignId, row.value.featureAssetId ?? ""),
    enabled: !!row.value.featureAssetId,
  })),
);
type Parameter = { key: string; valueType: string; required: boolean };
const parameters = computed<Parameter[]>(() => (feature.data.value?.parameters ?? []) as Parameter[]);

const NUMBERS = new Set(["INTEGER", "DECIMAL"]);
const choiceOptions = computed(() => (props.choices ?? []).map((choice) => ({ value: choice.key, label: choice.label || choice.key })));
/** Kinds of parameters a column of each kind fills (the API's rule). */
const TRACK_FILLS: Record<string, readonly string[]> = {
  INTEGER: ["INTEGER", "DECIMAL"],
  BONUS: ["INTEGER", "DECIMAL"],
  DIE: ["DIE"],
  DISTANCE: ["DISTANCE"],
  TEXT: ["TEXT"],
};
const trackOptions = (parameter: Parameter) =>
  (props.tracks ?? [])
    .filter((track) => TRACK_FILLS[track.valueType]?.includes(parameter.valueType))
    .map((track) => ({ value: track.key, label: track.label || track.key }));
const contextOptions = computed(() =>
  [...(props.classLevels ? ["level.class", "level.source"] : []), ...BINDING_CONTEXT_KEYS].map((key) => {
    const [, ability, modifier] = key.split(".");
    if (key === "level.character") return { value: key, label: t("features.grants.contexts.level") };
    if (key === "level.class") return { value: key, label: t("features.grants.contexts.classLevel") };
    if (key === "level.source") return { value: key, label: t("features.grants.contexts.sourceLevel") };
    if (key === "proficiencyBonus") return { value: key, label: t("features.grants.contexts.proficiencyBonus") };
    const name = t(`common.rules.abilities.${ability as (typeof ABILITIES)[number]}`);
    return { value: key, label: modifier ? t("features.grants.contexts.abilityModifier", { ability: name }) : t("features.grants.contexts.ability", { ability: name }) };
  }),
);
/** Kinds with an own input: numbers, switches, text. Others only take a choice's answer, or keep their stored value. */
const typed = (parameter: Parameter) => NUMBERS.has(parameter.valueType) || parameter.valueType === "BOOLEAN" || parameter.valueType === "TEXT";
/**
 * Where a parameter's value may come from: fixed, from the character (numbers), from a choice of
 * the content, from a column of its table (any kind: a die per level, too).
 */
const sourcesOf = (parameter: Parameter): BindingRow["source"][] => [
  ...(typed(parameter) || bindingOf(parameter)?.kind === "RAW" ? (["STATIC"] as const) : []),
  ...(NUMBERS.has(parameter.valueType) ? (["CONTEXT"] as const) : []),
  ...(choiceOptions.value.length ? (["CHOICE"] as const) : []),
  ...(trackOptions(parameter).length || bindingOf(parameter)?.source === "TRACK" ? (["TRACK"] as const) : []),
];
const sourceOf = (parameter: Parameter): BindingRow["source"] => bindingOf(parameter)?.source ?? sourcesOf(parameter)[0] ?? "STATIC";
const errorOf = (parameter: Parameter) => {
  const binding = bindingOf(parameter);
  return binding ? error(`bindings.${row.value.bindings.indexOf(binding)}`) : "";
};

function bindingOf(parameter: Parameter): BindingRow | undefined {
  return row.value.bindings.find((binding) => binding.parameterKey === parameter.key);
}

/** Sets a parameter's binding; an emptied optional one is dropped (the feature's default applies). */
function bind(parameter: Parameter, change: Partial<BindingRow>): void {
  const current = bindingOf(parameter);
  const kind: BindingRow["kind"] = NUMBERS.has(parameter.valueType) ? "NUMBER" : parameter.valueType === "BOOLEAN" ? "BOOLEAN" : "TEXT";
  const next: BindingRow = { parameterKey: parameter.key, source: "STATIC", kind, text: "", flag: false, raw: null, contextKey: "", choiceKey: "", trackKey: "", ...current, ...change };
  const empty = next.source === "STATIC" && next.kind !== "BOOLEAN" && next.kind !== "RAW" && !next.text.trim();
  const rest = row.value.bindings.filter((binding) => binding.parameterKey !== parameter.key);
  row.value.bindings = empty && !parameter.required ? rest : [...rest, next];
}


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
      {{ t("features.grants.featureN", { n: index + 1 }) }}
    </legend>
    <div class="flex items-start gap-3">
      <FormField
        :label="t('features.grants.feature')"
        required
        :error="error('featureAssetId')"
        class="min-w-0 flex-1"
      >
        <ContentReferenceInput
          :id="fieldId('feature')"
          hide-remove
          :model-value="row.featureAssetId"
          :campaign-id="campaignId"
          :types="['FEATURE']"
          icon="nav-talente"
          :hint="t('features.grants.featureSearch')"
          :invalid="!!error('featureAssetId')"
          :create-label="canCreate ? t('features.create.open') : undefined"
          @update:model-value="chooseFeature"
          @create="startCreate"
        />
      </FormField>
      <IconButton
        icon="aktion-loeschen"
        size="sm"
        class="mt-7"
        :label="t('features.grants.removeFeature', { n: index + 1 })"
        @click="emit('remove')"
      />
    </div>
    <div class="grid gap-4 md:grid-cols-2">
      <FormField
        v-slot="f"
        :label="t('features.grants.operation')"
      >
        <SelectInput
          :id="f.id"
          v-model="row.operation"
          :options="options(GRANT_OPERATIONS, 'features.grants.operations')"
        />
      </FormField>
      <slot name="options" />
    </div>
    <FormField
      v-if="row.operation !== 'GRANT'"
      :label="t('features.grants.target')"
      required
      :error="error('targetFeatureAssetId')"
    >
      <ContentReferenceInput
        :id="fieldId('target')"
        v-model="row.targetFeatureAssetId"
        :campaign-id="campaignId"
        :types="['FEATURE']"
        icon="nav-talente"
        :hint="t('features.grants.featureSearch')"
        :exclude="row.featureAssetId ? [row.featureAssetId] : []"
        :invalid="!!error('targetFeatureAssetId')"
      />
    </FormField>

    <section
      v-if="row.featureAssetId && (parameters.length || feature.isPending.value)"
      class="flex flex-col gap-3"
      :aria-label="t('features.grants.parameters')"
    >
      <p class="eyebrow">
        {{ t("features.grants.parameters") }}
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
        {{ t("features.grants.parametersLoading") }}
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
          <SegmentedControl
            v-if="sourcesOf(parameter).length > 1"
            :model-value="sourceOf(parameter)"
            :options="options(sourcesOf(parameter), 'features.grants.bindingSources')"
            :label="parameter.key"
            @update:model-value="bind(parameter, { source: $event as BindingRow['source'] })"
          />
          <SelectInput
            v-if="sourceOf(parameter) === 'CHOICE'"
            :id="fieldId(`param-${parameter.key}`)"
            :model-value="bindingOf(parameter)?.choiceKey ?? ''"
            :options="choiceOptions"
            :placeholder="t('features.grants.choiceKey')"
            :aria-label="`${parameter.key}: ${t('features.grants.choiceKey')}`"
            :invalid="!!errorOf(parameter)"
            @update:model-value="bind(parameter, { source: 'CHOICE', choiceKey: $event ?? '' })"
          />
          <SelectInput
            v-else-if="sourceOf(parameter) === 'TRACK'"
            :id="fieldId(`param-${parameter.key}`)"
            :model-value="bindingOf(parameter)?.trackKey ?? ''"
            :options="trackOptions(parameter)"
            :placeholder="t('features.grants.trackKey')"
            :aria-label="`${parameter.key}: ${t('features.grants.trackKey')}`"
            :invalid="!!errorOf(parameter)"
            @update:model-value="bind(parameter, { source: 'TRACK', trackKey: $event ?? '' })"
          />
          <SelectInput
            v-else-if="sourceOf(parameter) === 'CONTEXT'"
            :id="fieldId(`param-${parameter.key}`)"
            :model-value="bindingOf(parameter)?.contextKey ?? ''"
            :options="contextOptions"
            :placeholder="t('features.grants.contextKey')"
            :aria-label="`${parameter.key}: ${t('features.grants.contextKey')}`"
            :invalid="!!errorOf(parameter)"
            @update:model-value="bind(parameter, { source: 'CONTEXT', contextKey: $event ?? '' })"
          />
          <p
            v-else-if="!typed(parameter)"
            class="meta pt-2"
          >
            {{ bindingOf(parameter) ? t("features.grants.rawBinding") : t("features.grants.noBindingEditor") }}
          </p>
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
            :invalid="!!errorOf(parameter)"
            @update:model-value="bind(parameter, { text: String($event ?? '') })"
          />
          <p
            v-if="errorOf(parameter)"
            class="text-danger"
          >
            {{ errorOf(parameter) }}
          </p>
        </div>
      </div>
    </section>
    <CreateFeatureDialog
      v-model="creating"
      :campaign-id="campaignId"
      :name="createName"
      @created="chooseFeature"
    />
  </fieldset>
</template>
