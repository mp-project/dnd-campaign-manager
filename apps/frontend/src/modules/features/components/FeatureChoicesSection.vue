<script setup lang="ts">
/**
 * Choices the feature asks for when it is gained: what kind of thing is chosen, how many, its own
 * options (a name, maybe linked content) and, for content, kinds of the compendium to choose from.
 */
import { computed } from "vue";

import BaseButton from "@/components/base/BaseButton.vue";
import CheckBox from "@/components/base/CheckBox.vue";
import FormField from "@/components/base/FormField.vue";
import IconButton from "@/components/base/IconButton.vue";
import SelectInput from "@/components/base/SelectInput.vue";
import TextInput from "@/components/base/TextInput.vue";
import { useAppI18n } from "@/core/i18n";
import ContentReferenceInput from "@/modules/search/components/ContentReferenceInput.vue";

import type { FeatureForm } from "../featureEditing";
import { blankChoice, blankOption, type ChoiceRow, FEATURE_CHOICE_ASSET_TYPES, FEATURE_CHOICE_TYPES } from "../featureParts";

const form = defineModel<FeatureForm>("form", { required: true });
const props = defineProps<{ campaignId: string; partErrors: Record<string, string> }>();

const { t } = useAppI18n();
const error = (path: string) => props.partErrors[path] ?? "";
// i18n-dynamic: features.editor.choiceTypes.*, features.editor.assetTypes.*
const typeOptions = computed(() => FEATURE_CHOICE_TYPES.map((value) => ({ value, label: t(`features.editor.choiceTypes.${value}`) })));
/** Options may link content where a choice is about content or a named option. */
const linkable = (choice: ChoiceRow) => choice.choiceType === "ASSET" || choice.choiceType === "OPTION";

function setFilter(choice: ChoiceRow, kind: string, on: boolean): void {
  choice.filterTypes = on ? [...choice.filterTypes, kind] : choice.filterTypes.filter((entry) => entry !== kind);
}
</script>

<template>
  <div class="flex flex-col gap-3">
    <p class="meta">
      {{ t("features.editor.choicesHint") }}
    </p>
    <p
      v-if="!form.choices.length"
      class="text-ink-2"
    >
      {{ t("features.editor.noChoices") }}
    </p>
    <fieldset
      v-for="(choice, index) in form.choices"
      :key="choice.key"
      class="card-sunk flex flex-col gap-4 p-4"
    >
      <legend class="sr-only">
        {{ t("features.editor.choiceN", { n: index + 1 }) }}
      </legend>
      <div class="flex items-start gap-3">
        <div class="flex min-w-0 flex-1 flex-wrap items-start gap-4">
          <FormField
            v-slot="f"
            :label="t('features.editor.choiceType')"
            class="min-w-48 flex-1"
          >
            <SelectInput
              :id="f.id"
              v-model="choice.choiceType"
              :options="typeOptions"
            />
          </FormField>
          <FormField
            v-slot="f"
            :label="t('features.editor.minimum')"
            :error="error(`choices.${index}.minimum`)"
            class="w-24"
          >
            <TextInput
              :id="f.id"
              v-model="choice.minimum"
              inputmode="numeric"
              :invalid="f.invalid"
              :aria-describedby="f.describedby"
            />
          </FormField>
          <FormField
            v-slot="f"
            :label="t('features.editor.maximumCount')"
            :error="error(`choices.${index}.maximum`)"
            class="w-24"
          >
            <TextInput
              :id="f.id"
              v-model="choice.maximum"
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
          :label="t('features.editor.removeChoice', { n: index + 1 })"
          @click="form.choices.splice(index, 1)"
        />
      </div>

      <fieldset
        v-if="choice.choiceType === 'ASSET'"
        class="flex flex-col gap-1"
      >
        <legend class="text-sm font-semibold text-ink">
          {{ t("features.editor.choiceFilter") }}
        </legend>
        <p class="meta">
          {{ t("features.editor.choiceFilterHint") }}
        </p>
        <div class="flex flex-wrap gap-x-6">
          <CheckBox
            v-for="kind in FEATURE_CHOICE_ASSET_TYPES"
            :key="kind"
            :model-value="choice.filterTypes.includes(kind)"
            :label="t(`features.editor.assetTypes.${kind}`)"
            @update:model-value="setFilter(choice, kind, $event as boolean)"
          />
        </div>
      </fieldset>

      <fieldset class="flex flex-col gap-2">
        <legend class="text-sm font-semibold text-ink">
          {{ t("features.editor.choiceOptions") }}
        </legend>
        <p
          v-if="error(`choices.${index}.options`)"
          class="text-danger"
        >
          {{ error(`choices.${index}.options`) }}
        </p>
        <div
          v-for="(option, optionIndex) in choice.options"
          :key="option.code"
          class="flex items-start gap-2"
        >
          <div class="grid min-w-0 flex-1 gap-3 md:grid-cols-2">
            <FormField
              v-slot="f"
              :label="t('features.editor.optionLabel', { n: optionIndex + 1 })"
              required
              :error="error(`choices.${index}.options.${optionIndex}.label`)"
            >
              <TextInput
                :id="f.id"
                v-model="option.label"
                :invalid="f.invalid"
                :aria-describedby="f.describedby"
                :aria-required="f.required || undefined"
              />
            </FormField>
            <FormField
              v-if="linkable(choice)"
              v-slot="f"
              :label="t('features.editor.optionLink')"
            >
              <ContentReferenceInput
                :id="f.id"
                v-model="option.linkedAssetId"
                hide-remove
                :campaign-id="campaignId"
                :types="[...FEATURE_CHOICE_ASSET_TYPES]"
                icon="orig-verknuepfung"
              />
            </FormField>
          </div>
          <IconButton
            icon="aktion-loeschen"
            size="sm"
            class="mt-7"
            :label="t('features.editor.removeOption', { n: optionIndex + 1 })"
            @click="choice.options.splice(optionIndex, 1)"
          />
        </div>
        <div>
          <BaseButton
            icon="aktion-hinzufuegen"
            size="sm"
            :disabled="choice.options.length >= 100"
            @click="choice.options.push(blankOption(choice.options))"
          >
            {{ t("features.editor.addOption") }}
          </BaseButton>
        </div>
      </fieldset>
    </fieldset>
    <div>
      <BaseButton
        icon="aktion-hinzufuegen"
        :disabled="form.choices.length >= 50"
        @click="form.choices.push(blankChoice(form.choices))"
      >
        {{ t("features.editor.addChoice") }}
      </BaseButton>
    </div>
  </div>
</template>
