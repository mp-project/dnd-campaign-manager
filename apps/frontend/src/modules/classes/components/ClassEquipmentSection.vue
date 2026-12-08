<script setup lang="ts">
/**
 * The starting equipment of a class as options the player picks one of (A, B …): items, money, or
 * both. An entry is a named item or one the player picks by category ("a martial weapon"); an entry
 * marked "or the one before" is an alternative to it ("a shield or a simple weapon"). Category codes
 * or items a stored choice names that the editor doesn't offer stay as they are.
 */
import BaseButton from "@/components/base/BaseButton.vue";
import CheckBox from "@/components/base/CheckBox.vue";
import FormField from "@/components/base/FormField.vue";
import IconButton from "@/components/base/IconButton.vue";
import SegmentedControl from "@/components/base/SegmentedControl.vue";
import SelectInput from "@/components/base/SelectInput.vue";
import TextInput from "@/components/base/TextInput.vue";
import InfoNote from "@/components/page/InfoNote.vue";
import { useAppI18n } from "@/core/i18n";
import { useRuleLabels } from "@/core/rules/ruleLabels";
import { CURRENCIES } from "@/core/rules/vocabulary";
import { ITEM_CATEGORIES, TOOL_CATEGORIES } from "@/modules/items/model";
import ContentReferenceInput from "@/modules/search/components/ContentReferenceInput.vue";

import type { ClassErrors, ClassForm } from "../classEditing";
import { blankEntry, blankEquipment, ENTRY_TYPES, EQUIPMENT_OPTION_TYPES, type EntryRow } from "../classParts";

const form = defineModel<ClassForm>("form", { required: true });
const props = defineProps<{
  campaignId: string;
  errors: ClassErrors;
  partErrors: Record<string, string>;
}>();

const { t } = useAppI18n();
const labels = useRuleLabels();
const error = (path: string) => props.partErrors[path] ?? "";
// i18n-dynamic: classes.editor.optionTypes.*, classes.editor.entryTypes.*, items.categories.*, items.toolCategories.*
const typeOptions = EQUIPMENT_OPTION_TYPES.map((value) => ({ value, label: t(`classes.editor.optionTypes.${value}`) }));
const entryOptions = ENTRY_TYPES.map((value) => ({ value, label: t(`classes.editor.entryTypes.${value}`) }));
const currencyOptions = CURRENCIES.map((value) => ({ value, label: labels.currency(value) }));

/** The categories an entry's kind offers, by code and name. */
const categoriesOf = (entry: EntryRow): { value: string; label: string }[] =>
  entry.entryType === "TOOL_CHOICE"
    ? TOOL_CATEGORIES.map((value) => ({ value, label: t(`items.toolCategories.${value}`) }))
    : ITEM_CATEGORIES.map((value) => ({ value, label: t(`items.categories.${value}`) }));
/** Stored categories the editor doesn't offer for the kind; they stay. */
const otherCategories = (entry: EntryRow) => entry.categories.filter((code) => !categoriesOf(entry).some((option) => option.value === code));

function setCategory(entry: EntryRow, code: string, on: boolean): void {
  entry.categories = on ? [...entry.categories, code] : entry.categories.filter((value) => value !== code);
}

/** Another kind of entry: categories of the other kind no longer fit. */
function changeEntryType(entry: EntryRow, type: EntryRow["entryType"]): void {
  if (type === entry.entryType) return;
  const offered = new Set([...ITEM_CATEGORIES, ...TOOL_CATEGORIES] as string[]);
  entry.entryType = type;
  entry.categories = entry.categories.filter((code) => !offered.has(code));
}
</script>

<template>
  <div class="flex flex-col gap-3">
    <p class="meta">
      {{ t("classes.editor.equipmentHint") }}
    </p>
    <p
      v-if="!form.equipment.length"
      class="text-ink-2"
    >
      {{ t("classes.editor.noEquipment") }}
    </p>
    <fieldset
      v-for="(option, index) in form.equipment"
      :key="option.key"
      class="card-sunk flex flex-col gap-4 p-4"
    >
      <legend class="sr-only">
        {{ t("classes.editor.equipmentN", { n: index + 1 }) }}
      </legend>
      <div class="flex items-start gap-3">
        <div class="flex min-w-0 flex-1 flex-wrap items-start gap-4">
          <FormField
            v-slot="f"
            :label="t('classes.editor.equipmentName')"
            :hint="t('classes.editor.equipmentNameHint')"
            required
            :error="error(`equipment.${index}.name`)"
            class="w-40"
          >
            <TextInput
              :id="f.id"
              v-model="option.name"
              :invalid="f.invalid"
              :aria-describedby="f.describedby"
              :aria-required="f.required || undefined"
            />
          </FormField>
          <FormField :label="t('classes.editor.optionType')">
            <SegmentedControl
              v-model="option.optionType"
              :options="typeOptions"
              :label="t('classes.editor.optionType')"
            />
          </FormField>
        </div>
        <IconButton
          icon="aktion-loeschen"
          size="sm"
          class="mt-7"
          :label="t('classes.editor.removeEquipment', { n: index + 1 })"
          @click="form.equipment.splice(index, 1)"
        />
      </div>

      <div
        v-if="option.optionType !== 'EQUIPMENT'"
        class="flex flex-wrap items-start gap-4"
      >
        <FormField
          v-slot="f"
          :label="t('classes.editor.currencyAmount')"
          required
          :error="error(`equipment.${index}.currencyAmount`)"
          class="w-32"
        >
          <TextInput
            :id="f.id"
            v-model="option.currencyAmount"
            inputmode="numeric"
            :invalid="f.invalid"
            :aria-describedby="f.describedby"
            :aria-required="f.required || undefined"
          />
        </FormField>
        <FormField
          v-slot="f"
          :label="t('classes.editor.currencyCode')"
          required
          :error="error(`equipment.${index}.currencyCode`)"
          class="w-48"
        >
          <SelectInput
            :id="f.id"
            v-model="option.currencyCode"
            :options="currencyOptions"
            :placeholder="t('classes.editor.currencyPlaceholder')"
            :invalid="f.invalid"
            :aria-describedby="f.describedby"
          />
        </FormField>
      </div>

      <fieldset
        v-if="option.optionType !== 'CURRENCY'"
        class="flex flex-col gap-3"
      >
        <legend class="text-sm font-semibold text-ink">
          {{ t("classes.editor.entries") }}
        </legend>
        <p
          v-if="error(`equipment.${index}.entries`)"
          class="text-danger"
        >
          {{ error(`equipment.${index}.entries`) }}
        </p>
        <div
          v-for="(entry, entryIndex) in option.entries"
          :key="entry.key"
          class="flex flex-col gap-3 border-t border-line pt-3 first-of-type:border-t-0 first-of-type:pt-0"
        >
          <CheckBox
            v-if="entryIndex > 0"
            v-model="entry.orPrevious"
            :label="t('classes.editor.orPrevious')"
          />
          <div class="flex items-start gap-3">
            <div class="flex min-w-0 flex-1 flex-wrap items-start gap-4">
              <FormField
                v-slot="f"
                :label="t('classes.editor.entryType')"
                class="min-w-48 flex-1"
              >
                <SelectInput
                  :id="f.id"
                  :model-value="entry.entryType"
                  :options="entryOptions"
                  @update:model-value="changeEntryType(entry, $event as EntryRow['entryType'])"
                />
              </FormField>
              <FormField
                v-if="entry.entryType === 'FIXED_ITEM'"
                v-slot="f"
                :label="t('classes.editor.quantity')"
                :error="error(`equipment.${index}.entries.${entryIndex}.quantity`)"
                class="w-24"
              >
                <TextInput
                  :id="f.id"
                  v-model="entry.quantity"
                  inputmode="numeric"
                  :invalid="f.invalid"
                  :aria-describedby="f.describedby"
                />
              </FormField>
              <FormField
                v-else
                v-slot="f"
                :label="t('classes.editor.choiceCount')"
                :error="error(`equipment.${index}.entries.${entryIndex}.choiceCount`)"
                class="w-24"
              >
                <TextInput
                  :id="f.id"
                  v-model="entry.choiceCount"
                  inputmode="numeric"
                  :invalid="f.invalid"
                  :aria-describedby="f.describedby"
                />
              </FormField>
            </div>
            <IconButton
              icon="aktion-loeschen"
              size="sm"
              class="mt-7"
              :label="t('classes.editor.removeEntry', { n: entryIndex + 1 })"
              @click="option.entries.splice(entryIndex, 1)"
            />
          </div>
          <FormField
            v-if="entry.entryType === 'FIXED_ITEM'"
            v-slot="f"
            :label="t('classes.editor.item')"
            required
            :error="error(`equipment.${index}.entries.${entryIndex}.itemAssetId`)"
          >
            <ContentReferenceInput
              :id="f.id"
              v-model="entry.itemAssetId"
              :campaign-id="campaignId"
              :types="['ITEM']"
              icon="nav-gegenstaende"
              :invalid="f.invalid"
            />
          </FormField>
          <fieldset v-else>
            <legend class="text-sm font-semibold text-ink">
              {{ entry.entryType === "TOOL_CHOICE" ? t("classes.editor.toolCategories") : t("classes.editor.itemCategories") }}
            </legend>
            <p
              v-if="error(`equipment.${index}.entries.${entryIndex}.categories`)"
              class="text-danger"
            >
              {{ error(`equipment.${index}.entries.${entryIndex}.categories`) }}
            </p>
            <div class="grid gap-x-4 md:grid-cols-2">
              <CheckBox
                v-for="category in categoriesOf(entry)"
                :key="category.value"
                :model-value="entry.categories.includes(category.value)"
                :label="category.label"
                @update:model-value="setCategory(entry, category.value, $event as boolean)"
              />
            </div>
            <InfoNote
              v-if="otherCategories(entry).length || entry.codes.length"
              class="mt-2"
            >
              {{ t("classes.editor.entryKept") }}
            </InfoNote>
          </fieldset>
        </div>
        <div>
          <BaseButton
            icon="aktion-hinzufuegen"
            size="sm"
            :disabled="option.entries.length >= 50"
            @click="option.entries.push(blankEntry(option.entries))"
          >
            {{ t("classes.editor.addEntry") }}
          </BaseButton>
        </div>
      </fieldset>
    </fieldset>
    <div>
      <BaseButton
        icon="aktion-hinzufuegen"
        :disabled="form.equipment.length >= 10"
        @click="form.equipment = [...form.equipment, blankEquipment(form.equipment)]"
      >
        {{ t("classes.editor.addEquipment") }}
      </BaseButton>
    </div>
  </div>
</template>
