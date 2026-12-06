<script setup lang="ts" generic="F extends SectionForm">
/**
 * The features a class grants, each at a level: granted, upgrading or replacing another one, maybe
 * only when a choice of the class picks it, with parameters fixed, from the character (class level
 * too), from a choice of the class or from a column of its table.
 */
import { computed } from "vue";

import BaseButton from "@/components/base/BaseButton.vue";
import FormField from "@/components/base/FormField.vue";
import SelectInput from "@/components/base/SelectInput.vue";
import TextInput from "@/components/base/TextInput.vue";
import { useAppI18n } from "@/core/i18n";
import { blankGrant } from "@/modules/features/grants";
import FeatureGrantRow from "@/modules/features/components/FeatureGrantRow.vue";

import { useChoiceLabel } from "../choiceLabel";
import type { SectionForm } from "../classParts";

const form = defineModel<F>("form", { required: true });
const props = defineProps<{
  campaignId: string;
  errors: Partial<Record<string, string>>;
  partErrors: Record<string, string>;
  /** The first level the content has (a subclass: the level it is chosen at). */
  firstLevel?: number;
}>();

const { t } = useAppI18n();
const choiceLabel = useChoiceLabel();
const error = (path: string) => props.partErrors[path] ?? "";
/** Grant errors by `featureGrants.<index>.<field>`, as the shared grant row reads them. */
const grantErrors = computed(() =>
  Object.fromEntries(Object.entries(props.partErrors).flatMap(([path, message]) => (path.startsWith("grants.") ? [[`featureGrants.${path.slice(7)}`, message]] : []))),
);
const choices = computed(() => form.value.choices.map((choice) => ({ key: choice.key, label: choiceLabel(choice) })));
const conditionOptions = computed(() => choices.value.map((choice) => ({ value: choice.key, label: choice.label })));
const tracks = computed(() => form.value.tracks.map((track, index) => ({ key: track.key, label: track.label || t("classes.editor.trackN", { n: index + 1 }), valueType: track.valueType })));

function addGrant(): void {
  const last = form.value.grants[form.value.grants.length - 1];
  form.value.grants = [...form.value.grants, { ...blankGrant(form.value.grants), level: last?.level ?? String(props.firstLevel ?? 1), choiceKey: "", isRequired: true }];
}

function removeGrant(index: number): void {
  const key = form.value.grants[index]?.key;
  form.value.grants = form.value.grants.filter((_, at) => at !== index);
  // A choice asked for by the removed grant is now made at its level, on its own.
  for (const choice of form.value.choices) if (choice.grantKey === key) choice.grantKey = "";
}
</script>

<template>
  <div class="flex flex-col gap-3">
    <p class="meta">
      {{ t("classes.editor.featuresHint") }}
    </p>
    <p
      v-if="!form.grants.length"
      class="text-ink-2"
    >
      {{ t("classes.editor.noFeatures") }}
    </p>
    <FeatureGrantRow
      v-for="(grant, index) in form.grants"
      :key="grant.key"
      :model-value="grant"
      :campaign-id="campaignId"
      :index="index"
      :errors="grantErrors"
      :choices="choices"
      :tracks="tracks"
      class-levels
      @remove="removeGrant(index)"
    >
      <template #options>
        <FormField
          v-slot="f"
          :label="t('classes.dialog.level')"
          required
          :error="error(`grants.${index}.level`)"
        >
          <TextInput
            :id="f.id"
            v-model="grant.level"
            inputmode="numeric"
            :invalid="f.invalid"
            :aria-describedby="f.describedby"
            :aria-required="f.required || undefined"
          />
        </FormField>
        <FormField
          v-if="choices.length || grant.choiceKey"
          v-slot="f"
          :label="t('classes.editor.grantCondition')"
          :hint="t('classes.editor.grantConditionHint')"
          :error="error(`grants.${index}.choiceKey`)"
          class="md:col-span-2"
        >
          <SelectInput
            :id="f.id"
            :model-value="grant.choiceKey"
            :options="[{ value: '', label: t('classes.editor.grantAlways') }, ...conditionOptions]"
            :invalid="f.invalid"
            :aria-describedby="f.describedby"
            @update:model-value="grant.choiceKey = String($event ?? '')"
          />
        </FormField>
      </template>
    </FeatureGrantRow>
    <div>
      <BaseButton
        icon="aktion-hinzufuegen"
        :disabled="form.grants.length >= 200"
        @click="addGrant"
      >
        {{ t("classes.editor.addFeature") }}
      </BaseButton>
    </div>
  </div>
</template>
