<script setup lang="ts">
/**
 * The starting equipment of a background as options the player picks one of (A, B …): a package of
 * items, coins, or both. An entry is a named item or one the player picks by category ("one type
 * of artisan's tools"); items a stored choice is limited to are kept as they are.
 */
import BaseButton from "@/components/base/BaseButton.vue";
import CheckBox from "@/components/base/CheckBox.vue";
import FormField from "@/components/base/FormField.vue";
import IconButton from "@/components/base/IconButton.vue";
import SegmentedControl from "@/components/base/SegmentedControl.vue";
import TextInput from "@/components/base/TextInput.vue";
import InfoNote from "@/components/page/InfoNote.vue";
import { useAppI18n } from "@/core/i18n";
import { useRuleLabels } from "@/core/rules/ruleLabels";
import { CURRENCIES } from "@/core/rules/vocabulary";
import { ITEM_CATEGORIES, TOOL_CATEGORIES } from "@/modules/items/model";
import ContentReferenceInput from "@/modules/search/components/ContentReferenceInput.vue";

import type { BackgroundErrors, BackgroundForm } from "../backgroundEditing";
import { blankEntry, blankEquipment, type EntryRow, type ItemCategory, OPTION_TYPES, type ToolCategory } from "../backgroundParts";

const form = defineModel<BackgroundForm>("form", { required: true });
const props = defineProps<{
  campaignId: string;
  errors: BackgroundErrors;
  partErrors: Record<string, string>;
}>();

const { t } = useAppI18n();
const labels = useRuleLabels();
const error = (path: string) => props.partErrors[path] ?? "";
// i18n-dynamic: backgrounds.editor.optionTypes.*, backgrounds.editor.entryKinds.*, items.categories.*, items.toolCategories.*
const typeOptions = OPTION_TYPES.map((value) => ({ value, label: t(`backgrounds.editor.optionTypes.${value}`) }));
const kindOptions = (["ITEM", "CHOICE"] as const).map((value) => ({ value, label: t(`backgrounds.editor.entryKinds.${value}`) }));

function toggle<T extends string>(list: T[], value: T, on: boolean): T[] {
  return on ? [...list, value] : list.filter((entry) => entry !== value);
}
const setCategory = (entry: EntryRow, category: ItemCategory, on: boolean) => (entry.categories = toggle(entry.categories, category, on));
const setTool = (entry: EntryRow, category: ToolCategory, on: boolean) => (entry.toolCategories = toggle(entry.toolCategories, category, on));
</script>

<template>
  <div class="flex flex-col gap-3">
    <p class="meta">
      {{ t("backgrounds.editor.equipmentHint") }}
    </p>
    <p
      v-if="errors.equipmentOptions && !Object.keys(partErrors).some((path) => path.startsWith('equipmentOptions.'))"
      class="text-danger"
    >
      {{ errors.equipmentOptions }}
    </p>
    <p
      v-if="!form.equipmentOptions.length"
      class="text-ink-2"
    >
      {{ t("backgrounds.editor.noEquipment") }}
    </p>
    <fieldset
      v-for="(option, index) in form.equipmentOptions"
      :key="option.key"
      class="card-sunk flex flex-col gap-4 p-4"
    >
      <legend class="sr-only">
        {{ t("backgrounds.editor.equipmentN", { n: index + 1 }) }}
      </legend>
      <div class="flex items-start gap-3">
        <div class="flex min-w-0 flex-1 flex-wrap items-start gap-4">
          <FormField
            v-slot="f"
            :label="t('backgrounds.editor.equipmentName')"
            required
            :error="error(`equipmentOptions.${index}.name`)"
            class="min-w-48 flex-1"
          >
            <TextInput
              :id="f.id"
              v-model="option.name"
              :invalid="f.invalid"
              :aria-describedby="f.describedby"
              :aria-required="f.required || undefined"
            />
          </FormField>
          <FormField :label="t('backgrounds.editor.optionType')">
            <SegmentedControl
              v-model="option.optionType"
              :options="typeOptions"
              :label="t('backgrounds.editor.optionType')"
            />
          </FormField>
        </div>
        <IconButton
          icon="aktion-loeschen"
          size="sm"
          class="mt-7"
          :label="t('backgrounds.editor.removeEquipment', { n: index + 1 })"
          @click="form.equipmentOptions.splice(index, 1)"
        />
      </div>

      <fieldset
        v-if="option.optionType !== 'EQUIPMENT'"
        class="flex flex-col gap-2"
      >
        <legend class="text-sm font-semibold text-ink">
          {{ t("backgrounds.editor.coins") }}
        </legend>
        <p
          v-if="error(`equipmentOptions.${index}.currency`)"
          class="text-danger"
        >
          {{ error(`equipmentOptions.${index}.currency`) }}
        </p>
        <div class="grid grid-cols-2 gap-3 md:grid-cols-5">
          <FormField
            v-for="currency in CURRENCIES"
            :key="currency"
            v-slot="f"
            :label="labels.currency(currency)"
            :error="error(`equipmentOptions.${index}.currency.${currency}`)"
          >
            <TextInput
              :id="f.id"
              v-model="option.currency[currency]"
              inputmode="numeric"
              :invalid="f.invalid"
              :aria-describedby="f.describedby"
            />
          </FormField>
        </div>
      </fieldset>

      <fieldset
        v-if="option.optionType !== 'CURRENCY'"
        class="flex flex-col gap-3"
      >
        <legend class="text-sm font-semibold text-ink">
          {{ t("backgrounds.editor.entries") }}
        </legend>
        <p
          v-if="error(`equipmentOptions.${index}.entries`)"
          class="text-danger"
        >
          {{ error(`equipmentOptions.${index}.entries`) }}
        </p>
        <div
          v-for="(entry, entryIndex) in option.entries"
          :key="entry.key"
          class="flex flex-col gap-3 border-t border-line pt-3 first-of-type:border-t-0 first-of-type:pt-0"
        >
          <div class="flex items-start gap-3">
            <div class="flex min-w-0 flex-1 flex-wrap items-start gap-4">
              <FormField :label="t('backgrounds.editor.entryKind')">
                <SegmentedControl
                  v-model="entry.kind"
                  :options="kindOptions"
                  :label="t('backgrounds.editor.entryKind')"
                />
              </FormField>
              <FormField
                v-slot="f"
                :label="t('backgrounds.editor.quantity')"
                :error="error(`equipmentOptions.${index}.entries.${entryIndex}.quantity`)"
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
            </div>
            <IconButton
              icon="aktion-loeschen"
              size="sm"
              class="mt-7"
              :label="t('backgrounds.editor.removeEntry', { n: entryIndex + 1 })"
              @click="option.entries.splice(entryIndex, 1)"
            />
          </div>
          <FormField
            v-if="entry.kind === 'ITEM'"
            v-slot="f"
            :label="t('backgrounds.editor.item')"
            required
            :error="error(`equipmentOptions.${index}.entries.${entryIndex}.itemAssetId`)"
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
          <template v-if="entry.kind === 'CHOICE'">
            <p
              v-if="error(`equipmentOptions.${index}.entries.${entryIndex}.categories`)"
              class="text-danger"
            >
              {{ error(`equipmentOptions.${index}.entries.${entryIndex}.categories`) }}
            </p>
            <fieldset>
              <legend class="text-sm font-semibold text-ink">
                {{ t("backgrounds.editor.itemCategories") }}
              </legend>
              <div class="grid gap-x-4 md:grid-cols-2">
                <CheckBox
                  v-for="category in ITEM_CATEGORIES"
                  :key="category"
                  :model-value="entry.categories.includes(category)"
                  :label="t(`items.categories.${category}`)"
                  @update:model-value="setCategory(entry, category, $event as boolean)"
                />
              </div>
            </fieldset>
            <fieldset>
              <legend class="text-sm font-semibold text-ink">
                {{ t("backgrounds.editor.toolCategories") }}
              </legend>
              <div class="grid gap-x-4 md:grid-cols-2">
                <CheckBox
                  v-for="category in TOOL_CATEGORIES"
                  :key="category"
                  :model-value="entry.toolCategories.includes(category)"
                  :label="t(`items.toolCategories.${category}`)"
                  @update:model-value="setTool(entry, category, $event as boolean)"
                />
              </div>
            </fieldset>
            <InfoNote v-if="entry.itemAssetIds.length">
              {{ t("backgrounds.editor.entryLimited", entry.itemAssetIds.length, { count: entry.itemAssetIds.length }) }}
            </InfoNote>
          </template>
        </div>
        <div>
          <BaseButton
            icon="aktion-hinzufuegen"
            size="sm"
            :disabled="option.entries.length >= 30"
            @click="option.entries.push(blankEntry(option.entries))"
          >
            {{ t("backgrounds.editor.addEntry") }}
          </BaseButton>
        </div>
      </fieldset>
    </fieldset>
    <div>
      <BaseButton
        icon="aktion-hinzufuegen"
        :disabled="form.equipmentOptions.length >= 10"
        @click="form.equipmentOptions = [...form.equipmentOptions, blankEquipment(form.equipmentOptions)]"
      >
        {{ t("backgrounds.editor.addEquipment") }}
      </BaseButton>
    </div>
  </div>
</template>
