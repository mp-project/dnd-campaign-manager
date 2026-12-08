<script setup lang="ts">
/**
 * What taking the class as another class asks for: minimum ability scores, all of them or one of
 * them (fighter: Strength 13 or Dexterity 13). The proficiencies it then gives are rules of the
 * proficiencies section ("as another class").
 */
import { computed } from "vue";

import BaseButton from "@/components/base/BaseButton.vue";
import FormField from "@/components/base/FormField.vue";
import IconButton from "@/components/base/IconButton.vue";
import SegmentedControl from "@/components/base/SegmentedControl.vue";
import SelectInput from "@/components/base/SelectInput.vue";
import TextInput from "@/components/base/TextInput.vue";
import { useAppI18n } from "@/core/i18n";
import { useRuleLabels } from "@/core/rules/ruleLabels";
import { ABILITIES } from "@/core/rules/vocabulary";

import type { ClassErrors, ClassForm } from "../classEditing";

const form = defineModel<ClassForm>("form", { required: true });
const props = defineProps<{
  errors: ClassErrors;
  partErrors: Record<string, string>;
}>();

const { t } = useAppI18n();
const rules = useRuleLabels();
const error = (path: string) => props.partErrors[path] ?? "";
const abilityOptions = ABILITIES.map((value) => ({ value, label: rules.ability(value) }));
const modeOptions = computed(() => [
  { value: "ALL" as const, label: t("classes.editor.requirementsAll") },
  { value: "ANY" as const, label: t("classes.editor.requirementsAny") },
]);

function addRequirement(): void {
  const free = ABILITIES.find((ability) => !form.value.requirements.some((row) => row.ability === ability)) ?? "str";
  form.value.requirements = [...form.value.requirements, { ability: free, minimum: "13" }];
}
</script>

<template>
  <div class="flex flex-col gap-3">
    <p class="meta">
      {{ t("classes.editor.multiclassHint") }}
    </p>
    <p
      v-if="!form.requirements.length"
      class="text-ink-2"
    >
      {{ t("classes.editor.noRequirements") }}
    </p>
    <SegmentedControl
      v-if="form.requirements.length > 1"
      v-model="form.multiclassMode"
      :options="modeOptions"
      :label="t('classes.editor.requirementsMode')"
    />
    <div
      v-for="(row, index) in form.requirements"
      :key="index"
      class="flex items-start gap-3"
    >
      <FormField
        v-slot="f"
        :label="t('classes.editor.requirementAbility')"
        :error="error(`requirements.${index}.ability`)"
        class="min-w-40 flex-1"
      >
        <SelectInput
          :id="f.id"
          v-model="row.ability"
          :options="abilityOptions"
          :invalid="f.invalid"
          :aria-describedby="f.describedby"
        />
      </FormField>
      <FormField
        v-slot="f"
        :label="t('classes.editor.requirementMinimum')"
        :error="error(`requirements.${index}.minimum`)"
        class="w-28"
      >
        <TextInput
          :id="f.id"
          v-model="row.minimum"
          inputmode="numeric"
          :invalid="f.invalid"
          :aria-describedby="f.describedby"
        />
      </FormField>
      <IconButton
        icon="aktion-loeschen"
        size="sm"
        class="mt-7"
        :label="t('classes.editor.removeRequirement', { n: index + 1 })"
        @click="form.requirements.splice(index, 1)"
      />
    </div>
    <div>
      <BaseButton
        icon="aktion-hinzufuegen"
        :disabled="form.requirements.length >= ABILITIES.length"
        @click="addRequirement"
      >
        {{ t("classes.editor.addRequirement") }}
      </BaseButton>
    </div>
  </div>
</template>
