<script setup lang="ts">
/**
 * Age and physique of a species: where its lifespan comes from (the ruleset, its own values, or
 * nowhere), adulthood and lifespans in years, notes, and height and weight as printed formulas.
 */
import FormField from "@/components/base/FormField.vue";
import SegmentedControl from "@/components/base/SegmentedControl.vue";
import TextArea from "@/components/base/TextArea.vue";
import TextInput from "@/components/base/TextInput.vue";

import { LIFESPAN_MODES, type SpeciesErrors, type SpeciesForm } from "../speciesEditing";
import { useSpeciesI18n } from "../i18n";

const form = defineModel<SpeciesForm>("form", { required: true });
defineProps<{ errors: SpeciesErrors }>();

const { t } = useSpeciesI18n();
// i18n-dynamic: species.editor.lifespanModes.*
const lifespanOptions = LIFESPAN_MODES.map((value) => ({ value, label: t(`species.editor.lifespanModes.${value}`) }));
const years = [
  ["adulthoodAge", "species.editor.adulthoodAge"],
  ["typicalLifespan", "species.editor.typicalLifespan"],
  ["maximumLifespan", "species.editor.maximumLifespan"],
] as const;
</script>

<template>
  <div class="flex flex-col gap-5">
    <FormField
      :label="t('species.editor.lifespanMode')"
      name="lifespanMode"
      :hint="t('species.editor.lifespanModeHint')"
      :error="errors.lifespanMode"
    >
      <div class="flex flex-wrap">
        <SegmentedControl
          v-model="form.lifespanMode"
          :options="lifespanOptions"
          :label="t('species.editor.lifespanMode')"
        />
      </div>
    </FormField>
    <div class="grid gap-4 md:grid-cols-3">
      <template
        v-for="[key, label] in years"
        :key="key"
      >
        <FormField
          v-if="key === 'adulthoodAge' || form.lifespanMode === 'SPECIES_SPECIFIC'"
          v-slot="f"
          :label="t(label)"
          :name="key"
          :error="errors[key]"
        >
          <TextInput
            :id="f.id"
            v-model="form[key]"
            inputmode="numeric"
            :invalid="f.invalid"
            :aria-describedby="f.describedby"
          />
        </FormField>
      </template>
    </div>
    <FormField
      v-slot="f"
      :label="t('species.editor.ageNotes')"
      name="ageNotes"
      :error="errors.ageNotes"
    >
      <TextArea
        :id="f.id"
        v-model="form.ageNotes"
        :rows="2"
        :invalid="f.invalid"
        :aria-describedby="f.describedby"
      />
    </FormField>
    <div class="grid gap-4 md:grid-cols-2">
      <FormField
        v-slot="f"
        :label="t('species.editor.heightFormula')"
        name="heightFormula"
        :hint="t('species.editor.formulaHint')"
        :error="errors.heightFormula"
      >
        <TextInput
          :id="f.id"
          v-model="form.heightFormula"
          :invalid="f.invalid"
          :aria-describedby="f.describedby"
        />
      </FormField>
      <FormField
        v-slot="f"
        :label="t('species.editor.weightFormula')"
        name="weightFormula"
        :error="errors.weightFormula"
      >
        <TextInput
          :id="f.id"
          v-model="form.weightFormula"
          :invalid="f.invalid"
          :aria-describedby="f.describedby"
        />
      </FormField>
    </div>
    <FormField
      v-slot="f"
      :label="t('species.editor.physicalNotes')"
      name="physicalNotes"
      :error="errors.physicalNotes"
    >
      <TextArea
        :id="f.id"
        v-model="form.physicalNotes"
        :rows="2"
        :invalid="f.invalid"
        :aria-describedby="f.describedby"
      />
    </FormField>
  </div>
</template>
