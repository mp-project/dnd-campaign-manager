<script setup lang="ts">
/**
 * The choices a character makes when taking the feat: a label, what is chosen, how many, another
 * choice to answer first, and the options. Abilities and damage types offer their values; spells,
 * feats, features, tools and weapons may link each option to content, or offer whatever the
 * campaign may use of that kind ("Aus dem Kompendium"; a stored narrowing stays as it is); other
 * kinds take named options.
 */
import { computed } from "vue";

import BaseButton from "@/components/base/BaseButton.vue";
import CheckBox from "@/components/base/CheckBox.vue";
import FormField from "@/components/base/FormField.vue";
import type { IconName } from "@/components/base/iconNames";
import IconButton from "@/components/base/IconButton.vue";
import SelectInput from "@/components/base/SelectInput.vue";
import TextInput from "@/components/base/TextInput.vue";
import ToggleSwitch from "@/components/base/ToggleSwitch.vue";
import InfoNote from "@/components/page/InfoNote.vue";
import { useAppI18n } from "@/core/i18n";
import { useRuleLabels } from "@/core/rules/ruleLabels";
import { ABILITIES, DAMAGE_TYPES } from "@/core/rules/vocabulary";
import ContentReferenceInput from "@/modules/search/components/ContentReferenceInput.vue";

import { ABILITY_CHOICES, answersBefore, blankChoice, blankOption, CHOICE_ASSET_TYPES, CHOICE_TYPES, type ChoiceRow, type FeatErrors, type FeatForm } from "../featEditing";

const form = defineModel<FeatForm>("form", { required: true });
const props = defineProps<{
  campaignId: string;
  errors: FeatErrors;
  /** Errors at the rows' fields, by path (`choices.0.label`). */
  partErrors: Record<string, string>;
}>();

const { t } = useAppI18n();
const labels = useRuleLabels();
// i18n-dynamic: feats.choiceTypes.*
const typeOptions = CHOICE_TYPES.map((value) => ({ value, label: t(`feats.choiceTypes.${value}`) }));
const error = (path: string) => props.partErrors[path] ?? "";

/** The values a choice of this kind offers (codes as the rules name them), or none for free options. */
function valuesOf(type: ChoiceRow["choiceType"]): { value: string; label: string }[] {
  if (ABILITY_CHOICES.has(type)) return ABILITIES.map((ability) => ({ value: ability, label: labels.ability(ability) }));
  if (type === "DAMAGE_TYPE") return DAMAGE_TYPES.map((damage) => ({ value: damage.toLowerCase(), label: labels.damageType(damage) }));
  return [];
}
const linkable = (row: ChoiceRow) => CHOICE_ASSET_TYPES[row.choiceType].length > 0;
const ICONS: Partial<Record<ChoiceRow["choiceType"], IconName>> = {
  SPELL: "nav-zauber",
  FEAT: "nav-talente",
  FEATURE_OPTION: "nav-talente",
  TOOL_PROFICIENCY: "nav-gegenstaende",
  WEAPON_PROFICIENCY: "nav-gegenstaende",
};
const dependencyOptions = (row: ChoiceRow) =>
  form.value.choices.filter((other) => other.key !== row.key).map((other) => ({ value: other.key, label: other.label.trim() || other.key }));
const tooMany = computed(() => form.value.choices.length >= 20);

/** Another kind means other options: they start over, and so does the catalog switch. */
function changeType(row: ChoiceRow, type: ChoiceRow["choiceType"]): void {
  if (type === row.choiceType) return;
  row.choiceType = type;
  row.options = [];
  row.raises = false;
  row.fromCatalog = false;
  row.criteria = {};
}

function chooseValue(row: ChoiceRow, index: number, code: string): void {
  const entry = valuesOf(row.choiceType).find((value) => value.value === code);
  row.options[index] = { code, label: entry?.label ?? code, linkedAssetId: null, forAnswers: row.options[index]?.forAnswers ?? [] };
}

function offerFor(option: ChoiceRow["options"][number], answer: string, on: boolean): void {
  option.forAnswers = on ? [...option.forAnswers, answer] : option.forAnswers.filter((entry) => entry !== answer);
}

function addOption(row: ChoiceRow): void {
  const values = valuesOf(row.choiceType);
  if (!values.length) {
    row.options.push(blankOption(row.options));
    return;
  }
  const free = values.find((value) => !row.options.some((option) => option.code === value.value));
  if (free) row.options.push({ code: free.value, label: free.label, linkedAssetId: null, forAnswers: [] });
}

/** Every value of the kind at once (all six abilities …). */
function addAll(row: ChoiceRow): void {
  for (const value of valuesOf(row.choiceType)) {
    if (!row.options.some((option) => option.code === value.value)) row.options.push({ code: value.value, label: value.label, linkedAssetId: null, forAnswers: [] });
  }
}

/**
 * A removed choice takes its ties along (bindings, other choices depending on it, the choice
 * repeating must differ in): a new choice may get its key again and must not inherit them.
 */
function remove(index: number): void {
  const key = form.value.choices[index]?.key;
  form.value.choices = form.value.choices.filter((_, at) => at !== index);
  if (!key) return;
  for (const choice of form.value.choices) if (choice.dependsOnChoiceKey === key) choice.dependsOnChoiceKey = "";
  if (form.value.repeatabilityChoiceKey === key) form.value.repeatabilityChoiceKey = "";
  for (const grant of form.value.featureGrants) {
    grant.bindings = grant.bindings.filter((binding) => !(binding.source === "CHOICE" && binding.choiceKey === key));
  }
}
</script>

<template>
  <div class="flex flex-col gap-3">
    <p class="meta">
      {{ t("feats.editor.choicesHint") }}
    </p>
    <p
      v-if="errors.choices && !Object.keys(partErrors).some((path) => path.startsWith('choices.'))"
      class="text-danger"
    >
      {{ errors.choices }}
    </p>
    <p
      v-if="!form.choices.length"
      class="text-ink-2"
    >
      {{ t("feats.editor.noChoices") }}
    </p>
    <fieldset
      v-for="(row, index) in form.choices"
      :key="row.key"
      class="card-sunk flex flex-col gap-4 p-4"
    >
      <legend class="sr-only">
        {{ t("feats.editor.choiceN", { n: index + 1 }) }}
      </legend>
      <div class="flex items-start gap-3">
        <FormField
          v-slot="f"
          :label="t('feats.editor.choiceLabel')"
          required
          :error="error(`choices.${index}.label`)"
          class="min-w-0 flex-1"
        >
          <TextInput
            :id="f.id"
            v-model="row.label"
            :placeholder="t('feats.editor.choiceLabelPlaceholder')"
            :invalid="f.invalid"
            :aria-describedby="f.describedby"
            :aria-required="f.required || undefined"
          />
        </FormField>
        <IconButton
          icon="aktion-loeschen"
          size="sm"
          class="mt-7"
          :label="t('feats.editor.removeChoice', { n: index + 1 })"
          @click="remove(index)"
        />
      </div>
      <div class="grid gap-4 md:grid-cols-3">
        <FormField
          v-slot="f"
          :label="t('feats.editor.choiceType')"
        >
          <SelectInput
            :id="f.id"
            :model-value="row.choiceType"
            :options="typeOptions"
            @update:model-value="changeType(row, $event as ChoiceRow['choiceType'])"
          />
        </FormField>
        <FormField
          v-slot="f"
          :label="t('feats.editor.minimumSelections')"
          :error="error(`choices.${index}.minimumSelections`)"
        >
          <TextInput
            :id="f.id"
            v-model="row.minimumSelections"
            inputmode="numeric"
            :invalid="f.invalid"
            :aria-describedby="f.describedby"
          />
        </FormField>
        <FormField
          v-slot="f"
          :label="t('feats.editor.maximumSelections')"
          :error="error(`choices.${index}.maximumSelections`)"
        >
          <TextInput
            :id="f.id"
            v-model="row.maximumSelections"
            inputmode="numeric"
            :invalid="f.invalid"
            :aria-describedby="f.describedby"
          />
        </FormField>
      </div>
      <FormField
        v-if="form.choices.length > 1"
        v-slot="f"
        :label="t('feats.editor.dependsOn')"
        :hint="t('feats.editor.dependsOnHint')"
        :error="error(`choices.${index}.dependsOnChoiceKey`)"
      >
        <SelectInput
          :id="f.id"
          v-model="row.dependsOnChoiceKey"
          :options="[{ value: '', label: t('feats.editor.dependsOnNone') }, ...dependencyOptions(row)]"
          :invalid="f.invalid"
          :aria-describedby="f.describedby"
        />
      </FormField>
      <ToggleSwitch
        v-if="row.choiceType === 'ABILITY_SCORE'"
        v-model="row.raises"
        :label="t('feats.editor.raises')"
        :description="t('feats.editor.raisesHint')"
      />
      <div
        v-if="row.choiceType === 'ABILITY_SCORE' && row.raises"
        class="grid gap-4 md:grid-cols-2"
      >
        <FormField
          v-slot="f"
          :label="t('feats.editor.increaseTotal')"
          :hint="t('feats.editor.increaseTotalHint')"
          :error="error(`choices.${index}.increaseTotal`)"
        >
          <TextInput
            :id="f.id"
            v-model="row.increaseTotal"
            inputmode="numeric"
            :invalid="f.invalid"
            :aria-describedby="f.describedby"
          />
        </FormField>
        <FormField
          v-slot="f"
          :label="t('feats.editor.increaseMaximum')"
          :error="error(`choices.${index}.increaseMaximum`)"
        >
          <TextInput
            :id="f.id"
            v-model="row.increaseMaximum"
            inputmode="numeric"
            :invalid="f.invalid"
            :aria-describedby="f.describedby"
          />
        </FormField>
      </div>
      <ToggleSwitch
        v-if="linkable(row)"
        v-model="row.fromCatalog"
        :label="t('feats.editor.fromCatalog')"
        :description="t('feats.editor.fromCatalogHint')"
      />
      <InfoNote v-if="linkable(row) && row.fromCatalog">
        {{ Object.keys(row.criteria).length ? t("feats.editor.catalogCriteria") : t("feats.editor.catalogAll") }}
      </InfoNote>
      <fieldset
        v-else
        class="flex flex-col gap-2"
      >
        <legend class="text-sm font-semibold text-ink">
          {{ t("feats.editor.options") }}
        </legend>
        <p
          v-if="error(`choices.${index}.options`)"
          class="text-danger"
        >
          {{ error(`choices.${index}.options`) }}
        </p>
        <div
          v-for="(option, optionIndex) in row.options"
          :key="option.code"
          class="flex flex-wrap items-start gap-2"
        >
          <FormField
            v-slot="f"
            :label="t('feats.editor.optionN', { n: optionIndex + 1 })"
            :error="error(`choices.${index}.options.${optionIndex}.label`)"
            class="min-w-0 flex-1"
          >
            <SelectInput
              v-if="valuesOf(row.choiceType).length"
              :id="f.id"
              :model-value="option.code"
              :options="valuesOf(row.choiceType).filter((entry) => entry.value === option.code || !row.options.some((other) => other.code === entry.value))"
              :invalid="f.invalid"
              :aria-describedby="f.describedby"
              @update:model-value="chooseValue(row, optionIndex, $event as string)"
            />
            <TextInput
              v-else
              :id="f.id"
              v-model="option.label"
              :invalid="f.invalid"
              :aria-describedby="f.describedby"
            />
          </FormField>
          <FormField
            v-if="linkable(row)"
            :label="t('feats.editor.optionLink')"
            class="min-w-0 flex-1"
          >
            <ContentReferenceInput
              :id="`choice-${row.key}-${option.code}-link`"
              v-model="option.linkedAssetId"
              hide-remove
              :campaign-id="campaignId"
              :types="CHOICE_ASSET_TYPES[row.choiceType]"
              :icon="ICONS[row.choiceType] ?? 'orig-verknuepfung'"
            />
          </FormField>
          <IconButton
            icon="aktion-loeschen"
            size="sm"
            class="mt-7"
            :label="t('feats.editor.removeOption', { n: optionIndex + 1 })"
            @click="row.options.splice(optionIndex, 1)"
          />
          <fieldset
            v-if="answersBefore(form.choices, row).length"
            class="flex w-full flex-wrap items-center gap-x-4"
          >
            <legend class="sr-only">
              {{ t("feats.editor.forAnswers") }}
            </legend>
            <span
              aria-hidden="true"
              class="meta"
            >{{ t("feats.editor.forAnswers") }}</span>
            <CheckBox
              v-for="before in answersBefore(form.choices, row)"
              :key="before.code"
              :model-value="option.forAnswers.includes(before.code)"
              :label="before.label.trim() || before.code"
              @update:model-value="offerFor(option, before.code, $event as boolean)"
            />
          </fieldset>
        </div>
        <div class="flex flex-wrap gap-2">
          <BaseButton
            icon="aktion-hinzufuegen"
            size="sm"
            :disabled="row.options.length >= (valuesOf(row.choiceType).length || 100)"
            @click="addOption(row)"
          >
            {{ t("feats.editor.addOption") }}
          </BaseButton>
          <BaseButton
            v-if="valuesOf(row.choiceType).length"
            size="sm"
            :disabled="row.options.length >= valuesOf(row.choiceType).length"
            @click="addAll(row)"
          >
            {{ t("feats.editor.addAllOptions") }}
          </BaseButton>
        </div>
      </fieldset>
    </fieldset>
    <div>
      <BaseButton
        icon="aktion-hinzufuegen"
        :disabled="tooMany"
        @click="form.choices = [...form.choices, blankChoice(form.choices)]"
      >
        {{ t("feats.editor.addChoice") }}
      </BaseButton>
    </div>
  </div>
</template>
