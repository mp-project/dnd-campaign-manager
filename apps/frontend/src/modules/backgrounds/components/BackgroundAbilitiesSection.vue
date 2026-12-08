<script setup lang="ts">
/**
 * The ability scores a background raises: from 2024 on +3 distributed by the player among three
 * abilities (at most +2 on one), before fixed increases or none. Only the modes of the campaign's
 * edition are offered; a stored other one stays shown so it can be changed.
 */
import { computed } from "vue";

import BaseButton from "@/components/base/BaseButton.vue";
import FormField from "@/components/base/FormField.vue";
import IconButton from "@/components/base/IconButton.vue";
import SegmentedControl from "@/components/base/SegmentedControl.vue";
import SelectInput from "@/components/base/SelectInput.vue";
import { useAppI18n } from "@/core/i18n";
import { useRuleLabels } from "@/core/rules/ruleLabels";
import { type Ability, ABILITIES } from "@/core/rules/vocabulary";

import type { BackgroundErrors, BackgroundForm } from "../backgroundEditing";
import { abilityModesFor } from "../backgroundParts";

const form = defineModel<BackgroundForm>("form", { required: true });
const props = defineProps<{
  errors: BackgroundErrors;
  partErrors: Record<string, string>;
  edition: number | null;
}>();

const { t } = useAppI18n();
const labels = useRuleLabels();
const error = (path: string) => props.partErrors[path] ?? "";
// i18n-dynamic: backgrounds.editor.abilityModes.*
const modeOptions = computed(() =>
  [...new Set([...abilityModesFor(props.edition), form.value.abilities.mode])].map((value) => ({
    value,
    label: t(`backgrounds.editor.abilityModes.${value}`),
  })),
);
const abilityOptions = ABILITIES.map((value) => ({ value, label: labels.ability(value) }));
const amountOptions = [
  { value: "1" as const, label: "+1" },
  { value: "2" as const, label: "+2" },
];
/** The abilities not yet raised, plus the row's own. */
const freeFor = (own: Ability | string) =>
  abilityOptions.filter((option) => option.value === own || !form.value.abilities.increases.some((row) => row.ability === option.value));

function addIncrease(): void {
  const free = ABILITIES.find((ability) => !form.value.abilities.increases.some((row) => row.ability === ability));
  if (free) form.value.abilities.increases.push({ ability: free, amount: "1" });
}
</script>

<template>
  <div class="flex flex-col gap-5">
    <p class="meta">
      {{ t("backgrounds.editor.abilitiesHint") }}
    </p>
    <FormField
      :label="t('backgrounds.editor.abilityMode')"
      name="abilityMode"
      :error="errors.abilityMode"
    >
      <SegmentedControl
        v-model="form.abilities.mode"
        :options="modeOptions"
        :label="t('backgrounds.editor.abilityMode')"
      />
    </FormField>

    <fieldset
      v-if="form.abilities.mode === 'CHOOSE_2024'"
      class="flex flex-col gap-3"
    >
      <legend class="text-sm font-semibold text-ink">
        {{ t("backgrounds.editor.allowedAbilities") }}
      </legend>
      <p class="meta">
        {{ t("backgrounds.editor.allowedAbilitiesHint") }}
      </p>
      <div class="grid gap-4 md:grid-cols-3">
        <FormField
          v-for="(_, index) in form.abilities.allowed"
          :key="index"
          v-slot="f"
          :label="t('backgrounds.editor.abilityN', { n: index + 1 })"
          :error="error(`abilities.${index}.allowed`)"
        >
          <SelectInput
            :id="f.id"
            v-model="form.abilities.allowed[index]"
            :options="abilityOptions"
            :placeholder="t('backgrounds.editor.abilityPlaceholder')"
            :invalid="f.invalid"
            :aria-describedby="f.describedby"
          />
        </FormField>
      </div>
    </fieldset>

    <fieldset
      v-else-if="form.abilities.mode === 'FIXED'"
      class="flex flex-col gap-3"
    >
      <legend class="text-sm font-semibold text-ink">
        {{ t("backgrounds.editor.increases") }}
      </legend>
      <p
        v-if="errors.abilities && !Object.keys(partErrors).some((path) => path.startsWith('abilities.'))"
        class="text-danger"
      >
        {{ errors.abilities }}
      </p>
      <div
        v-for="(row, index) in form.abilities.increases"
        :key="row.ability"
        class="flex items-start gap-3"
      >
        <FormField
          v-slot="f"
          :label="t('backgrounds.editor.abilityN', { n: index + 1 })"
          :error="error(`abilities.${index}.ability`)"
          class="min-w-0 flex-1"
        >
          <SelectInput
            :id="f.id"
            v-model="row.ability"
            :options="freeFor(row.ability)"
            :invalid="f.invalid"
            :aria-describedby="f.describedby"
          />
        </FormField>
        <FormField :label="t('backgrounds.editor.amount')">
          <SegmentedControl
            v-model="row.amount"
            :options="amountOptions"
            :label="t('backgrounds.editor.amount')"
          />
        </FormField>
        <IconButton
          icon="aktion-loeschen"
          size="sm"
          class="mt-7"
          :label="t('backgrounds.editor.removeIncrease', { n: index + 1 })"
          @click="form.abilities.increases.splice(index, 1)"
        />
      </div>
      <div>
        <BaseButton
          icon="aktion-hinzufuegen"
          size="sm"
          :disabled="form.abilities.increases.length >= ABILITIES.length"
          @click="addIncrease"
        >
          {{ t("backgrounds.editor.addIncrease") }}
        </BaseButton>
      </div>
    </fieldset>
  </div>
</template>
