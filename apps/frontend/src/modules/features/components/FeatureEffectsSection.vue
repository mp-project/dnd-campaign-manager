<script setup lang="ts">
/**
 * What the feature does, as templates: a bonus, a set value, advantage, a resistance or sense, uses
 * of a resource, healing, damage, movement or a note. Amounts are formulas, so they can grow with
 * level, parameters and tables; damage and healing roll fixed dice or dice of a parameter or table.
 * An effect belongs to an activation, or applies always. Effects the templates can't show (with a
 * condition) stay as stored and can only be removed.
 */
import { computed } from "vue";

import BaseButton from "@/components/base/BaseButton.vue";
import FormField from "@/components/base/FormField.vue";
import IconButton from "@/components/base/IconButton.vue";
import SelectInput from "@/components/base/SelectInput.vue";
import TextArea from "@/components/base/TextArea.vue";
import TextInput from "@/components/base/TextInput.vue";
import { useAppI18n } from "@/core/i18n";
import { useRuleLabels } from "@/core/rules/ruleLabels";
import { ADVANTAGE_TARGETS, BASE_VALUE_STATS, CONDITIONS, DAMAGE_TYPES, isAbilityScore, LANGUAGES, MODIFIER_STATS, MOVEMENT_MODES, SENSES } from "@/core/rules/vocabulary";
import { freeKey } from "@/core/ui/formRows";

import ContentReferenceInput from "@/modules/search/components/ContentReferenceInput.vue";

import type { FeatureForm } from "../featureEditing";
import { blankEffect, CONTENT_GRANTS, DIE_FACE_VALUES, EFFECT_TYPES, type EffectRow, type EffectType, GRANT_TYPES, vocabularyOf } from "../featureParts";
import { useVariableLabels } from "../variables";
import FormulaInput from "./FormulaInput.vue";

const form = defineModel<FeatureForm>("form", { required: true });
const props = defineProps<{ campaignId: string; partErrors: Record<string, string> }>();

const { t } = useAppI18n();
const rules = useRuleLabels();
const variableLabel = useVariableLabels();
const error = (path: string) => props.partErrors[path] ?? "";
// i18n-dynamic: features.editor.effectTypes.*, features.editor.activationTypes.*, features.editor.diceSources.*
const typeOptions = computed(() => EFFECT_TYPES.map((value) => ({ value, label: t(`features.editor.effectTypes.${value}`) })));
const activationOptions = computed(() => [
  { value: "", label: t("features.editor.always") },
  ...form.value.activations.map((activation, index) => ({
    value: activation.key,
    label: t("features.editor.activationOption", { n: index + 1, type: t(`features.editor.activationTypes.${activation.activationType}`) }),
  })),
]);
const vocabulary = computed(() => vocabularyOf(form.value));
const variables = computed(() => [...vocabulary.value.values]);
const diceRefOptions = computed(() => [...vocabulary.value.dice].map((key) => ({ value: key, label: `${variableLabel(key)} · ${key}` })));
const diceSourceOptions = computed(() => (["FIXED", "REF", "NONE"] as const).map((value) => ({ value, label: t(`features.editor.diceSources.${value}`) })));
const resourceOptions = computed(() => form.value.resources.map((resource) => ({ value: resource.key, label: resource.name.trim() || resource.key })));
const faces = computed(() => DIE_FACE_VALUES.map((face) => ({ value: face, label: rules.dice("", face) })));
const modeOptions = computed(() => (["ADVANTAGE", "DISADVANTAGE"] as const).map((value) => ({ value, label: rules.advantageMode(value) })));
const grantOptions = computed(() => GRANT_TYPES.map((value) => ({ value, label: rules.grantType(value) })));

/** The stored value too, when it is none of the list's (shown as it is). */
const listed = (values: readonly string[], current: string, label: (value: string) => string) =>
  [...values, ...(current && !values.includes(current) ? [current] : [])].map((value) => ({ value, label: label(value) }));
const statOptions = (row: EffectRow) =>
  listed(row.type === "MODIFIER" ? MODIFIER_STATS : row.type === "BASE_VALUE" ? BASE_VALUE_STATS : ADVANTAGE_TARGETS, row.stat, rules.stat);
const damageOptions = (current: string) => listed(DAMAGE_TYPES, current, rules.damageType);
/** What a grant names: a damage type, a condition, a sense, a language; proficiencies are typed. */
const grantValueOptions = (row: EffectRow) => {
  if (["RESISTANCE", "IMMUNITY", "VULNERABILITY"].includes(row.grantType)) return damageOptions(row.grantValue);
  if (row.grantType === "CONDITION_IMMUNITY") return listed(CONDITIONS, row.grantValue, rules.condition);
  if (row.grantType === "SENSE") return listed(SENSES, row.grantValue, rules.sense);
  if (row.grantType === "LANGUAGE") return listed(LANGUAGES, row.grantValue, rules.language);
  return null;
};
const movementOptions = (current: string) => listed(MOVEMENT_MODES, current, rules.movementMode);

function add(): void {
  form.value.effects.push(blankEffect(freeKey("effect", form.value.effects), "MODIFIER", form.value.activations.length === 1 ? form.value.activations[0]!.key : ""));
}

/** A new kind starts from its template, keeping the activation. */
function changeType(index: number, type: EffectType): void {
  const row = form.value.effects[index]!;
  form.value.effects[index] = { ...blankEffect(row.key, type, row.activationKey), resourceKey: type === "RESOURCE" ? (form.value.resources[0]?.key ?? "") : "" };
}

function changeGrantType(row: EffectRow, grantType: EffectRow["grantType"]): void {
  row.grantType = grantType;
  row.grantValue = "";
}
</script>

<template>
  <div class="flex flex-col gap-3">
    <p class="meta">
      {{ t("features.editor.effectsHint") }}
    </p>
    <p
      v-if="!form.effects.length"
      class="text-ink-2"
    >
      {{ t("features.editor.noEffects") }}
    </p>
    <fieldset
      v-for="(row, index) in form.effects"
      :key="row.key"
      class="card-sunk flex flex-col gap-4 p-4"
    >
      <legend class="sr-only">
        {{ t("features.editor.effectN", { n: index + 1 }) }}
      </legend>
      <div class="flex items-start gap-3">
        <div class="grid min-w-0 flex-1 gap-4 md:grid-cols-2">
          <p
            v-if="row.kept"
            class="text-ink-2 md:col-span-2"
          >
            {{ t("features.editor.keptEffect", { type: t(`features.editor.effectTypes.${row.kept.payload.type}`) }) }}
          </p>
          <FormField
            v-else
            v-slot="f"
            :label="t('features.editor.effectType')"
          >
            <SelectInput
              :id="f.id"
              :model-value="row.type"
              :options="typeOptions"
              @update:model-value="changeType(index, $event as EffectType)"
            />
          </FormField>
          <FormField
            v-slot="f"
            :label="t('features.editor.effectActivation')"
            :error="error(`effects.${index}.activationKey`)"
          >
            <SelectInput
              :id="f.id"
              v-model="row.activationKey"
              :options="activationOptions"
              :invalid="f.invalid"
              :aria-describedby="f.describedby"
            />
          </FormField>

          <template v-if="!row.kept">
            <template v-if="row.type === 'MODIFIER' || row.type === 'BASE_VALUE' || row.type === 'ADVANTAGE'">
              <FormField
                v-if="row.type === 'ADVANTAGE'"
                v-slot="f"
                :label="t('features.editor.advantageMode')"
              >
                <SelectInput
                  :id="f.id"
                  v-model="row.mode"
                  :options="modeOptions"
                />
              </FormField>
              <FormField
                v-slot="f"
                :label="row.type === 'ADVANTAGE' ? t('features.editor.advantageOn') : t('features.editor.stat')"
                :error="error(`effects.${index}.stat`)"
              >
                <SelectInput
                  :id="f.id"
                  v-model="row.stat"
                  :options="statOptions(row)"
                  :invalid="f.invalid"
                  :aria-describedby="f.describedby"
                />
              </FormField>
            </template>

            <template v-if="row.type === 'GRANT'">
              <FormField
                v-slot="f"
                :label="t('features.editor.grantType')"
              >
                <SelectInput
                  :id="f.id"
                  :model-value="row.grantType"
                  :options="grantOptions"
                  @update:model-value="changeGrantType(row, $event as EffectRow['grantType'])"
                />
              </FormField>
              <FormField
                v-slot="f"
                :label="t('features.editor.grantValue')"
                required
                :error="error(`effects.${index}.grantValue`)"
              >
                <SelectInput
                  v-if="grantValueOptions(row)"
                  :id="f.id"
                  v-model="row.grantValue"
                  :options="grantValueOptions(row)!"
                  :placeholder="t('features.editor.choose')"
                  :invalid="f.invalid"
                  :aria-describedby="f.describedby"
                />
                <ContentReferenceInput
                  v-else-if="CONTENT_GRANTS[row.grantType]"
                  :id="f.id"
                  :key="row.grantType"
                  :model-value="row.grantValue || null"
                  :campaign-id="campaignId"
                  :types="[CONTENT_GRANTS[row.grantType]!]"
                  icon="orig-verknuepfung"
                  :invalid="f.invalid"
                  @update:model-value="row.grantValue = $event ?? ''"
                />
                <TextInput
                  v-else
                  :id="f.id"
                  v-model="row.grantValue"
                  :invalid="f.invalid"
                  :aria-describedby="f.describedby"
                />
              </FormField>
              <FormField
                v-if="row.grantType === 'SENSE'"
                v-slot="f"
                :label="t('features.editor.senseRange')"
                :error="error(`effects.${index}.senseRange`)"
              >
                <TextInput
                  :id="f.id"
                  v-model="row.senseRange"
                  inputmode="numeric"
                  :suffix="t('features.editor.units.ft')"
                  :invalid="f.invalid"
                  :aria-describedby="f.describedby"
                />
              </FormField>
            </template>

            <FormField
              v-if="row.type === 'RESOURCE'"
              v-slot="f"
              :label="t('features.editor.resource')"
              :error="error(`effects.${index}.resourceKey`)"
            >
              <SelectInput
                :id="f.id"
                v-model="row.resourceKey"
                :options="resourceOptions"
                :placeholder="t('features.editor.chooseResource')"
                :invalid="f.invalid"
                :aria-describedby="f.describedby"
              />
            </FormField>

            <template v-if="row.type === 'HEAL' || row.type === 'DAMAGE'">
              <FormField
                v-if="row.type === 'DAMAGE'"
                v-slot="f"
                :label="t('features.editor.damageType')"
                :error="error(`effects.${index}.damageType`)"
              >
                <SelectInput
                  :id="f.id"
                  v-model="row.damageType"
                  :options="damageOptions(row.damageType)"
                  :placeholder="t('features.editor.choose')"
                  :invalid="f.invalid"
                  :aria-describedby="f.describedby"
                />
              </FormField>
              <FormField
                v-slot="f"
                :label="t('features.editor.diceSource')"
                class="md:col-start-1"
              >
                <SelectInput
                  :id="f.id"
                  v-model="row.dice"
                  :options="diceSourceOptions"
                />
              </FormField>
              <div
                v-if="row.dice === 'FIXED'"
                class="flex items-start gap-2"
              >
                <FormField
                  v-slot="f"
                  :label="t('features.editor.diceCount')"
                  :error="error(`effects.${index}.diceCount`)"
                  class="min-w-0 flex-1"
                >
                  <FormulaInput
                    :id="f.id"
                    v-model="row.diceCount"
                    :variables="variables"
                    :option-names="vocabulary.names"
                    :invalid="f.invalid"
                    :describedby="f.describedby"
                  />
                </FormField>
                <FormField
                  v-slot="f"
                  :label="t('features.editor.die')"
                  class="w-28"
                >
                  <SelectInput
                    :id="f.id"
                    v-model="row.diceFaces"
                    :options="faces"
                  />
                </FormField>
              </div>
              <FormField
                v-else-if="row.dice === 'REF'"
                v-slot="f"
                :label="t('features.editor.diceRef')"
                :hint="diceRefOptions.length ? undefined : t('features.editor.noDiceRefs')"
                :error="error(`effects.${index}.diceRef`)"
              >
                <SelectInput
                  :id="f.id"
                  v-model="row.diceRef"
                  :options="diceRefOptions"
                  :placeholder="t('features.editor.choose')"
                  :invalid="f.invalid"
                  :aria-describedby="f.describedby"
                />
              </FormField>
            </template>

            <FormField
              v-if="row.type === 'MOVEMENT'"
              v-slot="f"
              :label="t('features.editor.movementMode')"
            >
              <SelectInput
                :id="f.id"
                v-model="row.movementMode"
                :options="movementOptions(row.movementMode)"
              />
            </FormField>

            <FormField
              v-if="row.type !== 'ADVANTAGE' && row.type !== 'GRANT' && row.type !== 'INFORMATION'"
              v-slot="f"
              :label="
                row.type === 'MOVEMENT'
                  ? t('features.editor.movementDistance')
                  : row.type === 'HEAL' || row.type === 'DAMAGE'
                    ? t('features.editor.flatAmount')
                    : t('features.editor.amount')
              "
              :hint="t('features.editor.formulaHint')"
              :error="error(`effects.${index}.amount`)"
            >
              <FormulaInput
                :id="f.id"
                v-model="row.amount"
                :variables="variables"
                :option-names="vocabulary.names"
                :invalid="f.invalid"
                :describedby="f.describedby"
              />
            </FormField>

            <FormField
              v-if="row.type === 'MODIFIER' && isAbilityScore(row.stat)"
              v-slot="f"
              :label="t('features.editor.maximumScore')"
              :hint="t('features.editor.maximumScoreHint')"
              :error="error(`effects.${index}.maximumScore`)"
            >
              <TextInput
                :id="f.id"
                v-model="row.maximumScore"
                inputmode="numeric"
                :invalid="f.invalid"
                :aria-describedby="f.describedby"
              />
            </FormField>

            <FormField
              v-if="row.type === 'INFORMATION'"
              v-slot="f"
              :label="t('features.editor.message')"
              required
              :error="error(`effects.${index}.message`)"
              class="md:col-span-2"
            >
              <TextArea
                :id="f.id"
                v-model="row.message"
                :rows="3"
                :invalid="f.invalid"
                :aria-describedby="f.describedby"
              />
            </FormField>
          </template>
        </div>
        <IconButton
          icon="aktion-loeschen"
          size="sm"
          class="mt-7"
          :label="t('features.editor.removeEffect', { n: index + 1 })"
          @click="form.effects.splice(index, 1)"
        />
      </div>
    </fieldset>
    <div>
      <BaseButton
        icon="aktion-hinzufuegen"
        :disabled="form.effects.length >= 50"
        @click="add"
      >
        {{ t("features.editor.addEffect") }}
      </BaseButton>
    </div>
  </div>
</template>
