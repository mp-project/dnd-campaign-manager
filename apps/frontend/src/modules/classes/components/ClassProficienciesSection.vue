<script setup lang="ts">
/**
 * The proficiencies of a class: what a character starting with it gets, and what taking it as
 * another class gives. Each rule names a kind (armor, weapons, tools, skills, saving throws) and is
 * fixed (all its options) or a choice of some of them. Tools are items; a stored code stays as it is.
 */
import BaseButton from "@/components/base/BaseButton.vue";
import FormField from "@/components/base/FormField.vue";
import IconButton from "@/components/base/IconButton.vue";
import SegmentedControl from "@/components/base/SegmentedControl.vue";
import SelectInput from "@/components/base/SelectInput.vue";
import TextInput from "@/components/base/TextInput.vue";
import { useAppI18n } from "@/core/i18n";
import { useRuleLabels } from "@/core/rules/ruleLabels";
import ContentReferenceInput from "@/modules/search/components/ContentReferenceInput.vue";

import type { ClassErrors, ClassForm } from "../classEditing";
import { ACQUISITION_MODES, blankProficiency, PROFICIENCY_TYPES, proficiencyCodes, type ProficiencyRow, SELECTION_MODES } from "../classParts";

const form = defineModel<ClassForm>("form", { required: true });
const props = defineProps<{
  campaignId: string;
  errors: ClassErrors;
  partErrors: Record<string, string>;
}>();

const { t } = useAppI18n();
const rules = useRuleLabels();
const error = (path: string) => props.partErrors[path] ?? "";
// i18n-dynamic: classes.proficiency.types.*, classes.editor.acquisitionModes.*, classes.editor.selectionModes.*
const typeOptions = PROFICIENCY_TYPES.map((value) => ({ value, label: t(`classes.proficiency.types.${value}`) }));
const acquisitionOptions = ACQUISITION_MODES.map((value) => ({ value, label: t(`classes.editor.acquisitionModes.${value}`) }));
const modeOptions = SELECTION_MODES.map((value) => ({ value, label: t(`classes.editor.selectionModes.${value}`) }));

function codeLabel(type: ProficiencyRow["type"], code: string): string {
  if (type === "ARMOR") return rules.armor(code);
  if (type === "WEAPON") return rules.weapon(code);
  if (type === "SKILL") return rules.skill(code);
  if (type === "SAVING_THROW") return rules.ability(code);
  return code;
}

/** The codes a kind offers that the rule doesn't have yet; a stored unknown code stays offered. */
function codesOf(row: ProficiencyRow, own: string | null): { value: string; label: string }[] {
  return [...new Set([...proficiencyCodes(row.type), ...(own ? [own] : [])])]
    .filter((code) => code === own || !row.options.some((option) => option.code === code))
    .map((code) => ({ value: code, label: codeLabel(row.type, code) }));
}

/** Another kind means other options: they start over. */
function changeType(row: ProficiencyRow, type: ProficiencyRow["type"]): void {
  if (type === row.type) return;
  row.type = type;
  row.options = [];
}

function addOption(row: ProficiencyRow): void {
  if (row.type === "TOOL") {
    row.options.push({ code: null, assetId: null });
    return;
  }
  const free = codesOf(row, null)[0];
  if (free) row.options.push({ code: free.value, assetId: null });
}
</script>

<template>
  <div class="flex flex-col gap-3">
    <p class="meta">
      {{ t("classes.editor.proficienciesHint") }}
    </p>
    <p
      v-if="!form.proficiencies.length"
      class="text-ink-2"
    >
      {{ t("classes.editor.noProficiencies") }}
    </p>
    <fieldset
      v-for="(row, index) in form.proficiencies"
      :key="row.key"
      class="card-sunk flex flex-col gap-4 p-4"
    >
      <legend class="sr-only">
        {{ t("classes.editor.proficiencyN", { n: index + 1 }) }}
      </legend>
      <div class="flex items-start gap-3">
        <div class="flex min-w-0 flex-1 flex-wrap items-start gap-4">
          <FormField
            v-slot="f"
            :label="t('classes.editor.proficiencyType')"
            class="min-w-40 flex-1"
          >
            <SelectInput
              :id="f.id"
              :model-value="row.type"
              :options="typeOptions"
              @update:model-value="changeType(row, $event as ProficiencyRow['type'])"
            />
          </FormField>
          <FormField :label="t('classes.editor.acquisitionMode')">
            <SegmentedControl
              v-model="row.acquisitionMode"
              :options="acquisitionOptions"
              :label="t('classes.editor.acquisitionMode')"
            />
          </FormField>
        </div>
        <IconButton
          icon="aktion-loeschen"
          size="sm"
          class="mt-7"
          :label="t('classes.editor.removeProficiency', { n: index + 1 })"
          @click="form.proficiencies.splice(index, 1)"
        />
      </div>
      <div class="flex flex-wrap items-start gap-4">
        <FormField :label="t('classes.editor.selectionMode')">
          <SegmentedControl
            v-model="row.selectionMode"
            :options="modeOptions"
            :label="t('classes.editor.selectionMode')"
          />
        </FormField>
        <FormField
          v-if="row.selectionMode === 'CHOOSE'"
          v-slot="f"
          :label="t('classes.editor.choiceCount')"
          :error="error(`proficiencies.${index}.choiceCount`)"
          class="w-24"
        >
          <TextInput
            :id="f.id"
            v-model="row.choiceCount"
            inputmode="numeric"
            :invalid="f.invalid"
            :aria-describedby="f.describedby"
          />
        </FormField>
      </div>
      <fieldset class="flex flex-col gap-2">
        <legend class="text-sm font-semibold text-ink">
          {{ t("classes.editor.options") }}
        </legend>
        <p
          v-if="error(`proficiencies.${index}.options`)"
          class="text-danger"
        >
          {{ error(`proficiencies.${index}.options`) }}
        </p>
        <div
          v-for="(option, optionIndex) in row.options"
          :key="optionIndex"
          class="flex items-start gap-2"
        >
          <FormField
            v-slot="f"
            :label="t('classes.editor.optionN', { n: optionIndex + 1 })"
            :error="error(`proficiencies.${index}.options.${optionIndex}`)"
            class="min-w-0 flex-1"
          >
            <ContentReferenceInput
              v-if="row.type === 'TOOL' && !option.code"
              :id="f.id"
              v-model="option.assetId"
              hide-remove
              :campaign-id="campaignId"
              :types="['ITEM']"
              icon="nav-gegenstaende"
              :invalid="f.invalid"
            />
            <TextInput
              v-else-if="row.type === 'TOOL'"
              :id="f.id"
              :model-value="option.code ?? ''"
              readonly
              :aria-describedby="f.describedby"
            />
            <SelectInput
              v-else
              :id="f.id"
              :model-value="option.code ?? ''"
              :options="codesOf(row, option.code)"
              :invalid="f.invalid"
              :aria-describedby="f.describedby"
              @update:model-value="option.code = String($event)"
            />
          </FormField>
          <IconButton
            icon="aktion-loeschen"
            size="sm"
            class="mt-7"
            :label="t('classes.editor.removeOption', { n: optionIndex + 1 })"
            @click="row.options.splice(optionIndex, 1)"
          />
        </div>
        <div>
          <BaseButton
            icon="aktion-hinzufuegen"
            size="sm"
            :disabled="row.options.length >= 100 || (row.type !== 'TOOL' && !codesOf(row, null).length)"
            @click="addOption(row)"
          >
            {{ t("classes.editor.addOption") }}
          </BaseButton>
        </div>
      </fieldset>
    </fieldset>
    <div>
      <BaseButton
        icon="aktion-hinzufuegen"
        :disabled="form.proficiencies.length >= 50"
        @click="form.proficiencies = [...form.proficiencies, blankProficiency(form.proficiencies)]"
      >
        {{ t("classes.editor.addProficiency") }}
      </BaseButton>
    </div>
  </div>
</template>
