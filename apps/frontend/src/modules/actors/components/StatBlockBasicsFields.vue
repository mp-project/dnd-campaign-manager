<script setup lang="ts">
/**
 * The base values of a stat block in an editor: size, creature type with subtype and alignment, the
 * six ability scores with their modifier and saving throw (proficient, or a printed value), and the
 * combat values. Empty combat values are computed: the field shows what the stat block will say
 * (`derived`, computed while typing).
 */
import { computed } from "vue";

import CheckBox from "@/components/base/CheckBox.vue";
import FormField from "@/components/base/FormField.vue";
import SelectInput from "@/components/base/SelectInput.vue";
import TextInput from "@/components/base/TextInput.vue";
import { useAppI18n } from "@/core/i18n";
import { useRuleLabels } from "@/core/rules/ruleLabels";
import { ABILITIES, ALIGNMENTS, CREATURE_SIZES, CREATURE_TYPES } from "@/core/rules/vocabulary";

import { useStatBlockFormat } from "../format";
import type { Derived } from "../model";
import type { StatBlockForm } from "../statBlockEditing";

const form = defineModel<StatBlockForm>("form", { required: true });
const props = defineProps<{
  /** Issues by field path (`abilities.str.score`, `combat.armorClass` …). */
  errors: Record<string, string>;
  derived: Derived;
}>();

const { t } = useAppI18n();
const rules = useRuleLabels();
const statFormat = useStatBlockFormat();
const error = (path: string) => props.errors[path] ?? "";

const sizeOptions = computed(() => CREATURE_SIZES.map((value) => ({ value, label: rules.size(value) })));
const typeOptions = computed(() => CREATURE_TYPES.map((value) => ({ value, label: rules.creatureType(value) })));
const alignmentOptions = computed(() => [
  { value: "", label: t("actors.editor.noAlignment") },
  ...ALIGNMENTS.map((value) => ({ value, label: rules.alignment(value) })),
]);
const signed = statFormat.signed;
const hitPointsHint = computed(() =>
  props.derived.hitPoints === null ? t("actors.editor.hitPointMaximumHint") : t("actors.editor.computedAs", { value: props.derived.hitPoints }),
);
</script>

<template>
  <div class="flex flex-col gap-6">
    <div class="grid gap-4 md:grid-cols-2">
      <FormField
        v-slot="f"
        :label="t('actors.editor.size')"
        name="size"
      >
        <SelectInput
          :id="f.id"
          v-model="form.size"
          :options="sizeOptions"
          :aria-describedby="f.describedby"
        />
      </FormField>
      <FormField
        v-slot="f"
        :label="t('actors.editor.creatureType')"
        name="creatureType"
      >
        <SelectInput
          :id="f.id"
          v-model="form.creatureType"
          :options="typeOptions"
          :aria-describedby="f.describedby"
        />
      </FormField>
      <FormField
        v-slot="f"
        :label="t('actors.editor.creatureSubtype')"
        name="creatureSubtype"
        :hint="t('actors.editor.creatureSubtypeHint')"
        :error="error('creatureSubtype')"
      >
        <TextInput
          :id="f.id"
          v-model="form.creatureSubtype"
          :invalid="f.invalid"
          :aria-describedby="f.describedby"
        />
      </FormField>
      <FormField
        v-slot="f"
        :label="t('actors.editor.alignment')"
        name="alignment"
      >
        <SelectInput
          :id="f.id"
          v-model="form.alignment"
          :options="alignmentOptions"
          :aria-describedby="f.describedby"
        />
      </FormField>
    </div>

    <fieldset class="flex flex-col gap-3">
      <legend class="text-sm font-semibold text-ink">
        {{ t("actors.editor.abilities") }}
      </legend>
      <p class="meta">
        {{ t("actors.editor.abilitiesHint") }}
      </p>
      <div class="grid grid-cols-[repeat(auto-fill,minmax(min(100%,9.25rem),1fr))] gap-3">
        <div
          v-for="ability in ABILITIES"
          :key="ability"
          class="card-sunk flex flex-col gap-2 p-3"
        >
          <FormField
            v-slot="f"
            :label="rules.ability(ability)"
            name="abilities"
            :error="error(`abilities.${ability}.score`)"
          >
            <TextInput
              :id="f.id"
              v-model="form.abilities[ability].score"
              inputmode="numeric"
              :suffix="t('actors.editor.modifier', { value: signed(derived.abilities[ability].modifier) })"
              :invalid="f.invalid"
              :aria-describedby="f.describedby"
            />
          </FormField>
          <CheckBox
            v-model="form.abilities[ability].savingThrowProficient"
            :label="t('actors.editor.savingThrowProficient')"
          />
          <FormField
            v-slot="f"
            :label="t('actors.editor.savingThrow')"
            :hint="form.abilities[ability].savingThrowOverride.trim() ? t('actors.editor.printedValue') : t('actors.editor.computedAs', { value: signed(derived.abilities[ability].savingThrow) })"
            :error="error(`abilities.${ability}.savingThrowOverride`)"
          >
            <TextInput
              :id="f.id"
              v-model="form.abilities[ability].savingThrowOverride"
              inputmode="numeric"
              :placeholder="signed(derived.abilities[ability].savingThrow)"
              :invalid="f.invalid"
              :aria-describedby="f.describedby"
            />
          </FormField>
        </div>
      </div>
    </fieldset>

    <fieldset class="flex flex-col gap-3">
      <legend class="text-sm font-semibold text-ink">
        {{ t("actors.editor.combat") }}
      </legend>
      <p class="meta">
        {{ t("actors.editor.combatHint") }}
      </p>
      <div class="grid gap-4 md:grid-cols-2">
        <FormField
          v-slot="f"
          :label="t('actors.statBlock.armorClass')"
          name="combat"
          :hint="t('actors.editor.computedAs', { value: derived.armorClass })"
          :error="error('combat.armorClass')"
        >
          <TextInput
            :id="f.id"
            v-model="form.combat.armorClass"
            inputmode="numeric"
            :placeholder="String(derived.armorClass)"
            :invalid="f.invalid"
            :aria-describedby="f.describedby"
          />
        </FormField>
        <FormField
          v-slot="f"
          :label="t('actors.editor.armorClassNote')"
          :hint="t('actors.editor.armorClassNoteHint')"
          :error="error('combat.armorClassNote')"
        >
          <TextInput
            :id="f.id"
            v-model="form.combat.armorClassNote"
            :invalid="f.invalid"
            :aria-describedby="f.describedby"
          />
        </FormField>
        <FormField
          v-slot="f"
          :label="t('actors.editor.hitPointFormula')"
          :hint="t('actors.editor.hitPointFormulaHint')"
          :error="error('combat.hitPointFormula')"
        >
          <TextInput
            :id="f.id"
            v-model="form.combat.hitPointFormula"
            :placeholder="t('actors.editor.hitPointFormulaPlaceholder')"
            :invalid="f.invalid"
            :aria-describedby="f.describedby"
          />
        </FormField>
        <FormField
          v-slot="f"
          :label="t('actors.editor.hitPointMaximum')"
          :hint="hitPointsHint"
          :error="error('combat.hitPointMaximum')"
        >
          <TextInput
            :id="f.id"
            v-model="form.combat.hitPointMaximum"
            inputmode="numeric"
            :placeholder="derived.hitPoints === null ? '' : String(derived.hitPoints)"
            :invalid="f.invalid"
            :aria-describedby="f.describedby"
          />
        </FormField>
        <FormField
          v-slot="f"
          :label="t('actors.statBlock.initiative')"
          :hint="t('actors.editor.computedAs', { value: signed(derived.initiative) })"
          :error="error('combat.initiativeBonus')"
        >
          <TextInput
            :id="f.id"
            v-model="form.combat.initiativeBonus"
            inputmode="numeric"
            :placeholder="signed(derived.initiative)"
            :invalid="f.invalid"
            :aria-describedby="f.describedby"
          />
        </FormField>
        <FormField
          v-slot="f"
          :label="t('actors.editor.proficiencyBonus')"
          :hint="t('actors.editor.proficiencyBonusHint', { value: signed(derived.proficiencyBonus) })"
          :error="error('combat.proficiencyBonus')"
        >
          <TextInput
            :id="f.id"
            v-model="form.combat.proficiencyBonus"
            inputmode="numeric"
            :placeholder="signed(derived.proficiencyBonus)"
            :invalid="f.invalid"
            :aria-describedby="f.describedby"
          />
        </FormField>
        <FormField
          v-slot="f"
          :label="t('actors.editor.legendaryActions')"
          :hint="t('actors.editor.legendaryActionsHint')"
          :error="error('combat.legendaryActions')"
        >
          <TextInput
            :id="f.id"
            v-model="form.combat.legendaryActions"
            inputmode="numeric"
            :invalid="f.invalid"
            :aria-describedby="f.describedby"
          />
        </FormField>
      </div>
    </fieldset>
  </div>
</template>
