<script setup lang="ts">
/**
 * Choices made when the spell is cast (a damage type, a form, an option of the spell): a label, how
 * many options are chosen and the options. A damage type choice offers the damage types. Choices
 * among content (`ASSET`) are kept as stored and can only be removed.
 */
import BaseButton from "@/components/base/BaseButton.vue";
import FormField from "@/components/base/FormField.vue";
import IconButton from "@/components/base/IconButton.vue";
import SelectInput from "@/components/base/SelectInput.vue";
import TextInput from "@/components/base/TextInput.vue";
import { useAppI18n } from "@/core/i18n";
import { useRuleLabels } from "@/core/rules/ruleLabels";
import { DAMAGE_TYPES } from "@/core/rules/vocabulary";

import type { SpellErrors, SpellForm } from "../spellEditing";
import { blankChoice, blankOption, CHOICE_TYPES, type ChoiceRow, damageTypeCode } from "../spellParts";

const form = defineModel<SpellForm>("form", { required: true });
const props = defineProps<{
  errors: SpellErrors;
  /** Errors at the rows' fields, by path (`choices.0.label`). */
  partErrors: Record<string, string>;
}>();

const { t } = useAppI18n();
const labels = useRuleLabels();
// i18n-dynamic: spells.editor.choiceTypes.*
const typeOptions = CHOICE_TYPES.map((value) => ({ value, label: t(`spells.editor.choiceTypes.${value}`) }));
const damageOptions = DAMAGE_TYPES.map((type) => ({ value: damageTypeCode(type), label: labels.damageType(type) }));
const error = (path: string) => props.partErrors[path] ?? "";

/** A damage type option names the type: its code is the type, its label the type's name. */
function chooseDamageType(row: ChoiceRow, index: number, code: string): void {
  const type = DAMAGE_TYPES.find((value) => damageTypeCode(value) === code);
  row.options[index] = { ...row.options[index]!, code, label: type ? labels.damageType(type) : code };
}

/** Switching to damage types starts the options over (codes of free options mean nothing there). */
function changeType(row: ChoiceRow, type: ChoiceRow["choiceType"]): void {
  if ((type === "DAMAGE_TYPE") !== (row.choiceType === "DAMAGE_TYPE")) row.options = [];
  row.choiceType = type;
}

function addOption(row: ChoiceRow): void {
  if (row.choiceType !== "DAMAGE_TYPE") {
    row.options.push(blankOption(row.options));
    return;
  }
  const free = DAMAGE_TYPES.find((type) => !row.options.some((option) => option.code === damageTypeCode(type)));
  if (free) row.options.push({ code: damageTypeCode(free), label: labels.damageType(free), linkedAssetId: null });
}
</script>

<template>
  <div class="flex flex-col gap-3">
    <p class="meta">
      {{ t("spells.editor.choicesHint") }}
    </p>
    <p
      v-if="!form.choices.length"
      class="text-ink-2"
    >
      {{ t("spells.editor.noChoices") }}
    </p>
    <fieldset
      v-for="(row, index) in form.choices"
      :key="row.key"
      class="card-sunk flex flex-col gap-4 p-4"
    >
      <legend class="sr-only">
        {{ t("spells.editor.choiceN", { n: index + 1 }) }}
      </legend>
      <div class="flex items-start gap-3">
        <FormField
          v-slot="f"
          :label="t('spells.editor.choiceLabel')"
          required
          :error="error(`choices.${index}.label`)"
          class="min-w-0 flex-1"
        >
          <TextInput
            :id="f.id"
            v-model="row.label"
            :readonly="!!row.kept"
            :placeholder="t('spells.editor.choiceLabelPlaceholder')"
            :invalid="f.invalid"
            :aria-describedby="f.describedby"
          />
        </FormField>
        <IconButton
          icon="aktion-loeschen"
          size="sm"
          class="mt-7"
          :label="t('spells.editor.removeChoice', { n: index + 1 })"
          @click="form.choices.splice(index, 1)"
        />
      </div>
      <p
        v-if="row.kept"
        class="text-ink-2"
      >
        {{ t("spells.editor.choiceKept") }}
      </p>
      <template v-else>
        <div class="grid gap-4 md:grid-cols-3">
          <FormField
            v-slot="f"
            :label="t('spells.editor.choiceType')"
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
            :label="t('spells.editor.minimumSelections')"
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
            :label="t('spells.editor.maximumSelections')"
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
        <fieldset class="flex flex-col gap-2">
          <legend class="text-sm font-semibold text-ink">
            {{ t("spells.editor.options") }}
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
            class="flex items-start gap-2"
          >
            <FormField
              v-slot="f"
              :label="t('spells.editor.optionN', { n: optionIndex + 1 })"
              :error="error(`choices.${index}.options.${optionIndex}.label`)"
              class="min-w-0 flex-1"
            >
              <SelectInput
                v-if="row.choiceType === 'DAMAGE_TYPE'"
                :id="f.id"
                :model-value="option.code"
                :options="damageOptions.filter((entry) => entry.value === option.code || !row.options.some((other) => other.code === entry.value))"
                :invalid="f.invalid"
                :aria-describedby="f.describedby"
                @update:model-value="chooseDamageType(row, optionIndex, $event as string)"
              />
              <TextInput
                v-else
                :id="f.id"
                v-model="option.label"
                :invalid="f.invalid"
                :aria-describedby="f.describedby"
              />
            </FormField>
            <IconButton
              icon="aktion-loeschen"
              size="sm"
              class="mt-7"
              :label="t('spells.editor.removeOption', { n: optionIndex + 1 })"
              @click="row.options.splice(optionIndex, 1)"
            />
          </div>
          <div>
            <BaseButton
              icon="aktion-hinzufuegen"
              size="sm"
              :disabled="row.options.length >= (row.choiceType === 'DAMAGE_TYPE' ? DAMAGE_TYPES.length : 100)"
              @click="addOption(row)"
            >
              {{ t("spells.editor.addOption") }}
            </BaseButton>
          </div>
        </fieldset>
      </template>
    </fieldset>
    <div>
      <BaseButton
        icon="aktion-hinzufuegen"
        :disabled="form.choices.length >= 50"
        @click="form.choices.push(blankChoice(form.choices))"
      >
        {{ t("spells.editor.addChoice") }}
      </BaseButton>
    </div>
  </div>
</template>
