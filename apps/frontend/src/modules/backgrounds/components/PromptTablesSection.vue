<script setup lang="ts">
/**
 * Roll tables of a background (personality traits, ideals, bonds, flaws …): a die, and entries
 * whose ranges cover every result without overlap; "Bereiche verteilen" splits the die over the
 * entries. A table without a die is a plain list to pick from.
 */
import BaseButton from "@/components/base/BaseButton.vue";
import FormField from "@/components/base/FormField.vue";
import IconButton from "@/components/base/IconButton.vue";
import SelectInput from "@/components/base/SelectInput.vue";
import TextInput from "@/components/base/TextInput.vue";
import { useAppI18n } from "@/core/i18n";

import type { BackgroundErrors, BackgroundForm } from "../backgroundEditing";
import { blankTable, PROMPT_TYPES, ROLL_DICE, spreadRolls, type TableRow } from "../backgroundParts";

const form = defineModel<BackgroundForm>("form", { required: true });
const props = defineProps<{
  errors: BackgroundErrors;
  partErrors: Record<string, string>;
}>();

const { t } = useAppI18n();
const error = (path: string) => props.partErrors[path] ?? "";
// i18n-dynamic: backgrounds.promptTypes.*
const typeOptions = PROMPT_TYPES.map((value) => ({ value, label: t(`backgrounds.promptTypes.${value}`) }));
const dieOptions = [
  { value: "", label: t("backgrounds.editor.noDie") },
  ...ROLL_DICE.map((faces) => ({ value: String(faces), label: t("backgrounds.dialog.die", { faces }) })),
];

/** A new entry takes the results after the last one, as far as the die goes. */
function addOption(table: TableRow): void {
  const last = Number(table.options.at(-1)?.rollMax ?? 0) || 0;
  const die = Number(table.rollDie) || 0;
  const next = die && last < die ? String(last + 1) : "";
  table.options.push({ rollMin: next, rollMax: next, text: "" });
}
</script>

<template>
  <div class="flex flex-col gap-3">
    <p class="meta">
      {{ t("backgrounds.editor.tablesHint") }}
    </p>
    <p
      v-if="errors.promptTables && !Object.keys(partErrors).some((path) => path.startsWith('promptTables.'))"
      class="text-danger"
    >
      {{ errors.promptTables }}
    </p>
    <p
      v-if="!form.promptTables.length"
      class="text-ink-2"
    >
      {{ t("backgrounds.editor.noTables") }}
    </p>
    <fieldset
      v-for="(table, index) in form.promptTables"
      :key="table.key"
      class="card-sunk flex flex-col gap-4 p-4"
    >
      <legend class="sr-only">
        {{ t("backgrounds.editor.tableN", { n: index + 1 }) }}
      </legend>
      <div class="flex items-start gap-3">
        <div class="flex min-w-0 flex-1 flex-wrap items-start gap-4">
          <FormField
            v-slot="f"
            :label="t('backgrounds.editor.tableTitle')"
            required
            class="min-w-48 flex-[2]"
            :error="error(`promptTables.${index}.title`)"
          >
            <TextInput
              :id="f.id"
              v-model="table.title"
              :invalid="f.invalid"
              :aria-describedby="f.describedby"
              :aria-required="f.required || undefined"
            />
          </FormField>
          <FormField
            v-slot="f"
            :label="t('backgrounds.editor.promptType')"
            class="min-w-56 flex-1"
          >
            <SelectInput
              :id="f.id"
              v-model="table.promptType"
              :options="typeOptions"
            />
          </FormField>
          <FormField
            v-slot="f"
            :label="t('backgrounds.editor.rollDie')"
            class="w-28"
          >
            <SelectInput
              :id="f.id"
              v-model="table.rollDie"
              :options="dieOptions"
            />
          </FormField>
        </div>
        <IconButton
          icon="aktion-loeschen"
          size="sm"
          class="mt-7"
          :label="t('backgrounds.editor.removeTable', { n: index + 1 })"
          @click="form.promptTables.splice(index, 1)"
        />
      </div>
      <fieldset class="flex flex-col gap-2">
        <legend class="text-sm font-semibold text-ink">
          {{ t("backgrounds.editor.tableOptions") }}
        </legend>
        <p
          v-if="error(`promptTables.${index}.options`)"
          class="text-danger"
        >
          {{ error(`promptTables.${index}.options`) }}
        </p>
        <div
          v-for="(option, optionIndex) in table.options"
          :key="optionIndex"
          class="flex items-start gap-2"
        >
          <template v-if="table.rollDie">
            <FormField
              v-slot="f"
              :label="t('backgrounds.editor.rollMin')"
              :error="error(`promptTables.${index}.options.${optionIndex}.rollMin`)"
              class="w-20 shrink-0"
            >
              <TextInput
                :id="f.id"
                v-model="option.rollMin"
                inputmode="numeric"
                :invalid="f.invalid"
                :aria-describedby="f.describedby"
              />
            </FormField>
            <FormField
              v-slot="f"
              :label="t('backgrounds.editor.rollMax')"
              :error="error(`promptTables.${index}.options.${optionIndex}.rollMax`)"
              class="w-20 shrink-0"
            >
              <TextInput
                :id="f.id"
                v-model="option.rollMax"
                inputmode="numeric"
                :invalid="f.invalid"
                :aria-describedby="f.describedby"
              />
            </FormField>
          </template>
          <FormField
            v-slot="f"
            :label="t('backgrounds.editor.tableOptionN', { n: optionIndex + 1 })"
            :error="error(`promptTables.${index}.options.${optionIndex}.text`)"
            class="min-w-0 flex-1"
          >
            <TextInput
              :id="f.id"
              v-model="option.text"
              :invalid="f.invalid"
              :aria-describedby="f.describedby"
            />
          </FormField>
          <IconButton
            icon="aktion-loeschen"
            size="sm"
            class="mt-7"
            :label="t('backgrounds.editor.removeTableOption', { n: optionIndex + 1 })"
            @click="table.options.splice(optionIndex, 1)"
          />
        </div>
        <div class="flex flex-wrap gap-2">
          <BaseButton
            icon="aktion-hinzufuegen"
            size="sm"
            :disabled="table.options.length >= 100"
            @click="addOption(table)"
          >
            {{ t("backgrounds.editor.addTableOption") }}
          </BaseButton>
          <BaseButton
            v-if="table.rollDie"
            size="sm"
            :disabled="!table.options.length || table.options.length > Number(table.rollDie)"
            @click="spreadRolls(table)"
          >
            {{ t("backgrounds.editor.spreadRolls") }}
          </BaseButton>
        </div>
      </fieldset>
    </fieldset>
    <div>
      <BaseButton
        icon="aktion-hinzufuegen"
        :disabled="form.promptTables.length >= 30"
        @click="form.promptTables = [...form.promptTables, blankTable(form.promptTables)]"
      >
        {{ t("backgrounds.editor.addTable") }}
      </BaseButton>
    </div>
  </div>
</template>
