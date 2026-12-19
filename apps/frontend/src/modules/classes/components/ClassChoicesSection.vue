<script setup lang="ts" generic="F extends SectionForm">
/**
 * The choices a character makes with the class (skills, a fighting style, invocations …), besides
 * the subclass, which the class makes at its subclass level by itself. A choice is made at the
 * start, at a level, or with the feature that asks for it (then at that feature's level); it offers
 * its own options (a name, maybe linked content) or content of the kinds its type allows.
 */
import { computed, watch } from "vue";

import BaseButton from "@/components/base/BaseButton.vue";
import CheckBox from "@/components/base/CheckBox.vue";
import FormField from "@/components/base/FormField.vue";
import IconButton from "@/components/base/IconButton.vue";
import SelectInput from "@/components/base/SelectInput.vue";
import TextInput from "@/components/base/TextInput.vue";
import { useAppI18n } from "@/core/i18n";
import { useContentReferences } from "@/core/content/references";
import ContentReferenceInput from "@/modules/search/components/ContentReferenceInput.vue";

import { blankChoice, blankChoiceOption, CHOICE_ASSET_TYPES, CHOICE_TYPES, type ChoiceRow, REPLACEMENT_POLICIES, type SectionForm } from "../classParts";

const form = defineModel<F>("form", { required: true });
const props = defineProps<{
  campaignId: string;
  errors: Partial<Record<string, string>>;
  partErrors: Record<string, string>;
  /** The first level the content has (a subclass: the level it is chosen at). */
  firstLevel?: number;
}>();

const { t } = useAppI18n();
const error = (path: string) => props.partErrors[path] ?? "";
// i18n-dynamic: classes.choiceTypes.*, classes.editor.replacementPolicies.*, classes.editor.assetTypes.*
const typeOptions = CHOICE_TYPES.map((value) => ({ value, label: t(`classes.choiceTypes.${value}`) }));
const policyOptions = REPLACEMENT_POLICIES.map((value) => ({ value, label: t(`classes.editor.replacementPolicies.${value}`) }));

const references = useContentReferences(
  computed(() => props.campaignId),
  computed(() => form.value.grants.flatMap((grant) => (grant.featureAssetId ? [grant.featureAssetId] : []))),
);
const grantOptions = computed(() => [
  { value: "", label: t("classes.editor.choiceOwnLevel") },
  ...form.value.grants.map((grant) => ({
    value: grant.key,
    label: t("classes.editor.grantAtLevel", { name: grant.featureAssetId ? references.nameOf(grant.featureAssetId) : grant.key, level: grant.level }),
  })),
]);
/** Whole-number columns of the level table can say how many are chosen at each level. */
const countOptions = computed(() => [
  { value: "", label: t("classes.editor.countFixed") },
  ...form.value.tracks.filter((track) => track.valueType === "INTEGER").map((track) => ({ value: track.key, label: track.label.trim() || track.key })),
]);
watch(
  () => countOptions.value.map((option) => option.value),
  (keys) => {
    for (const choice of form.value.choices) if (choice.countTrackKey && !keys.includes(choice.countTrackKey)) choice.countTrackKey = "";
  },
);
/** Counted by a column, the typed minimum and maximum no longer say anything. */
function countBy(choice: ChoiceRow, key: string): void {
  choice.countTrackKey = key;
  choice.minimum = "1";
  choice.maximum = "1";
}
const allowed = (choice: ChoiceRow) => CHOICE_ASSET_TYPES[choice.choiceType];

// A choice asked for by a feature is made at that feature's level.
watch(
  () => form.value.grants.map((grant) => [grant.key, grant.level]),
  () => {
    for (const choice of form.value.choices) {
      const grant = choice.grantKey ? form.value.grants.find((entry) => entry.key === choice.grantKey) : undefined;
      if (grant && choice.level !== grant.level) choice.level = grant.level;
    }
  },
  { deep: true, immediate: true },
);

function chooseGrant(choice: ChoiceRow, key: string): void {
  choice.grantKey = key;
  const grant = form.value.grants.find((entry) => entry.key === key);
  if (grant) choice.level = grant.level;
}

/** Another type offers other content: filter and links that no longer fit go. */
function changeType(choice: ChoiceRow, type: ChoiceRow["choiceType"]): void {
  if (type === choice.choiceType) return;
  const before = CHOICE_ASSET_TYPES[choice.choiceType] as readonly string[];
  choice.choiceType = type;
  const kinds = CHOICE_ASSET_TYPES[type] as readonly string[];
  choice.filterTypes = choice.filterTypes.filter((kind) => kinds.includes(kind));
  // A link may be of any kind the old type allowed: it stays only if the new type allows them all.
  if (!before.every((kind) => kinds.includes(kind))) for (const option of choice.options) option.linkedAssetId = null;
}

function setFilter(choice: ChoiceRow, kind: string, on: boolean): void {
  choice.filterTypes = on ? [...choice.filterTypes, kind] : choice.filterTypes.filter((entry) => entry !== kind);
}

function removeChoice(index: number): void {
  const key = form.value.choices[index]?.key;
  form.value.choices = form.value.choices.filter((_, at) => at !== index);
  // Features granted only by the removed choice, or taking a value from it, lose that tie.
  for (const grant of form.value.grants) {
    if (grant.choiceKey === key) grant.choiceKey = "";
    grant.bindings = grant.bindings.filter((binding) => !(binding.source === "CHOICE" && binding.choiceKey === key));
  }
}
</script>

<template>
  <div class="flex flex-col gap-3">
    <p class="meta">
      {{ t("classes.editor.choicesHint") }}
    </p>
    <p
      v-if="!form.choices.length"
      class="text-ink-2"
    >
      {{ t("classes.editor.noChoices") }}
    </p>
    <fieldset
      v-for="(choice, index) in form.choices"
      :key="choice.key"
      class="card-sunk flex flex-col gap-4 p-4"
    >
      <legend class="sr-only">
        {{ t("classes.editor.choiceN", { n: index + 1 }) }}
      </legend>
      <div class="flex items-start gap-3">
        <div class="grid min-w-0 flex-1 gap-4 md:grid-cols-2">
          <FormField
            v-slot="f"
            :label="t('classes.editor.choiceType')"
          >
            <SelectInput
              :id="f.id"
              :model-value="choice.choiceType"
              :options="typeOptions"
              @update:model-value="changeType(choice, $event as ChoiceRow['choiceType'])"
            />
          </FormField>
          <FormField
            v-slot="f"
            :label="t('classes.editor.choiceGrant')"
            :hint="t('classes.editor.choiceGrantHint')"
            :error="error(`choices.${index}.grantKey`)"
          >
            <SelectInput
              :id="f.id"
              :model-value="choice.grantKey"
              :options="grantOptions"
              :invalid="f.invalid"
              :aria-describedby="f.describedby"
              @update:model-value="chooseGrant(choice, String($event ?? ''))"
            />
          </FormField>
        </div>
        <IconButton
          icon="aktion-loeschen"
          size="sm"
          class="mt-7"
          :label="t('classes.editor.removeChoice', { n: index + 1 })"
          @click="removeChoice(index)"
        />
      </div>
      <div class="flex flex-wrap items-start gap-4">
        <FormField
          v-if="!choice.grantKey"
          v-slot="f"
          :label="t('classes.dialog.level')"
          :hint="t('classes.editor.choiceLevelHint')"
          :error="error(`choices.${index}.level`)"
          class="w-32"
        >
          <TextInput
            :id="f.id"
            v-model="choice.level"
            inputmode="numeric"
            :invalid="f.invalid"
            :aria-describedby="f.describedby"
          />
        </FormField>
        <FormField
          v-if="countOptions.length > 1"
          v-slot="f"
          :label="t('classes.editor.countTrack')"
          :hint="t('classes.editor.countTrackHint')"
          class="min-w-48 flex-1"
        >
          <SelectInput
            :id="f.id"
            :model-value="choice.countTrackKey"
            :options="countOptions"
            :aria-describedby="f.describedby"
            @update:model-value="countBy(choice, String($event ?? ''))"
          />
        </FormField>
        <FormField
          v-if="!choice.countTrackKey"
          v-slot="f"
          :label="t('classes.editor.minimum')"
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
          v-if="!choice.countTrackKey"
          v-slot="f"
          :label="t('classes.editor.maximum')"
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
        <FormField
          v-slot="f"
          :label="t('classes.editor.replacementPolicy')"
          class="min-w-48 flex-1"
        >
          <SelectInput
            :id="f.id"
            v-model="choice.replacementPolicy"
            :options="policyOptions"
          />
        </FormField>
      </div>

      <fieldset
        v-if="allowed(choice).length"
        class="flex flex-col gap-1"
      >
        <legend class="text-sm font-semibold text-ink">
          {{ t("classes.editor.choiceFilter") }}
        </legend>
        <p class="meta">
          {{ t("classes.editor.choiceFilterHint") }}
        </p>
        <div class="flex flex-wrap gap-x-6">
          <CheckBox
            v-for="kind in allowed(choice)"
            :key="kind"
            :model-value="choice.filterTypes.includes(kind)"
            :label="t(`classes.editor.assetTypes.${kind}`)"
            @update:model-value="setFilter(choice, kind, $event as boolean)"
          />
        </div>
      </fieldset>

      <fieldset class="flex flex-col gap-2">
        <legend class="text-sm font-semibold text-ink">
          {{ t("classes.editor.choiceOptions") }}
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
              :label="t('classes.editor.optionLabel', { n: optionIndex + 1 })"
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
              v-if="allowed(choice).length"
              v-slot="f"
              :label="t('classes.editor.optionLink')"
            >
              <ContentReferenceInput
                :id="f.id"
                v-model="option.linkedAssetId"
                hide-remove
                :campaign-id="campaignId"
                :types="[...allowed(choice)]"
                icon="orig-verknuepfung"
              />
            </FormField>
          </div>
          <IconButton
            icon="aktion-loeschen"
            size="sm"
            class="mt-7"
            :label="t('classes.editor.removeOption', { n: optionIndex + 1 })"
            @click="choice.options.splice(optionIndex, 1)"
          />
        </div>
        <div>
          <BaseButton
            icon="aktion-hinzufuegen"
            size="sm"
            :disabled="choice.options.length >= 100"
            @click="choice.options.push(blankChoiceOption(choice.options))"
          >
            {{ t("classes.editor.addOption") }}
          </BaseButton>
        </div>
      </fieldset>
    </fieldset>
    <div>
      <BaseButton
        icon="aktion-hinzufuegen"
        :disabled="form.choices.length >= 99"
        @click="form.choices = [...form.choices, blankChoice(form.choices)]"
      >
        {{ t("classes.editor.addChoice") }}
      </BaseButton>
    </div>
  </div>
</template>
