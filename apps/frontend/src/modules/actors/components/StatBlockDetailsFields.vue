<script setup lang="ts">
/**
 * The lists of a stat block in an editor, one entry per code of the rules' vocabulary (so nothing
 * is listed twice): skills with their training (or a printed bonus) and the bonus that follows,
 * movement per mode, senses with their range, languages (understood only, telepathy, a note for
 * what no list names) and defenses per damage type and condition. Distances in the campaign's unit.
 */
import { computed } from "vue";

import CheckBox from "@/components/base/CheckBox.vue";
import FormField from "@/components/base/FormField.vue";
import SelectInput from "@/components/base/SelectInput.vue";
import TextInput from "@/components/base/TextInput.vue";
import { useAppI18n } from "@/core/i18n";
import { useRuleLabels } from "@/core/rules/ruleLabels";
import { CONDITIONS, DAMAGE_TYPES, LANGUAGES, MOVEMENT_MODES, SENSES, SKILL_ABILITIES, SKILLS } from "@/core/rules/vocabulary";
import DistanceInput from "@/modules/campaign-settings/components/DistanceInput.vue";

import { useStatBlockFormat } from "../format";
import { type Derived, SKILL_PROFICIENCIES } from "../model";
import { type StatBlockForm, unknownLanguages } from "../statBlockEditing";

const form = defineModel<StatBlockForm>("form", { required: true });
const props = defineProps<{
  /** Issues by field path (`skills.stealth`, `speeds.FLY`, `senses.DARKVISION` …). */
  errors: Record<string, string>;
  derived: Derived;
}>();

// i18n-dynamic: actors.editor.proficiencies.*, actors.editor.defenseOptions.*
const { t } = useAppI18n();
const rules = useRuleLabels();
const statFormat = useStatBlockFormat();
const error = (path: string) => props.errors[path] ?? "";

const proficiencyOptions = computed(() => [
  { value: "NONE" as const, label: t("actors.editor.proficiencies.NONE") },
  ...SKILL_PROFICIENCIES.map((value) => ({ value, label: t(`actors.editor.proficiencies.${value}`) })),
]);
const bonusOf = (skill: string) => props.derived.skills.find((entry) => entry.skill === skill)?.bonus;
const defenseOptions = computed(() =>
  (["", "RESISTANCE", "IMMUNITY", "VULNERABILITY"] as const).map((value) => ({
    value,
    label: t(`actors.editor.defenseOptions.${value || "NONE"}`),
  })),
);

/** The languages offered: the rules' ones, then those an import stored that the app doesn't know. */
const languageCodes = computed(() => [...LANGUAGES, ...unknownLanguages(form.value)]);
const chosenLanguage = (code: string) => form.value.languages.entries.find((entry) => entry.code === code);
function toggleLanguage(code: string, on: boolean): void {
  const entries = form.value.languages.entries.filter((entry) => entry.code !== code);
  form.value.languages.entries = on ? [...entries, { code, understandsOnly: false }] : entries;
}
</script>

<template>
  <div class="flex flex-col gap-6">
    <fieldset class="flex flex-col gap-3">
      <legend class="text-sm font-semibold text-ink">
        {{ t("actors.statBlock.skills") }}
      </legend>
      <p class="meta">
        {{ t("actors.editor.skillsHint") }}
      </p>
      <div class="@container grid gap-2">
        <div
          v-for="skill in SKILLS"
          :key="skill"
          class="card-sunk grid grid-cols-[minmax(0,1fr)_5rem] items-center gap-x-3 gap-y-2 p-3 @md:grid-cols-[minmax(0,1fr)_2.5rem_10rem_5rem] @md:py-2"
          :class="form.skills[skill].proficiency === 'NONE' && !form.skills[skill].bonusOverride.trim() && 'opacity-80'"
        >
          <p class="min-w-0">
            <span class="block font-semibold wrap-break-word">{{ rules.skill(skill) }}</span>
            <span class="meta block">{{ rules.ability(SKILL_ABILITIES[skill]) }}</span>
          </p>
          <span
            v-if="bonusOf(skill) !== undefined"
            class="num text-right font-semibold"
          >{{ statFormat.signed(bonusOf(skill) ?? 0) }}</span>
          <span v-else />
          <SelectInput
            v-model="form.skills[skill].proficiency"
            :options="proficiencyOptions"
            :aria-label="t('actors.editor.skillProficiency', { skill: rules.skill(skill) })"
          />
          <TextInput
            v-model="form.skills[skill].bonusOverride"
            inputmode="numeric"
            :placeholder="t('actors.editor.ownBonus')"
            :aria-label="t('actors.editor.skillBonus', { skill: rules.skill(skill) })"
            :invalid="!!error(`skills.${skill}`)"
          />
          <p
            v-if="error(`skills.${skill}`)"
            class="col-span-full text-danger"
            role="alert"
          >
            {{ error(`skills.${skill}`) }}
          </p>
        </div>
      </div>
      <p class="meta">
        {{ t("actors.editor.passivePerception", { value: derived.passivePerception }) }}
      </p>
    </fieldset>

    <fieldset class="flex flex-col gap-3">
      <legend class="text-sm font-semibold text-ink">
        {{ t("actors.statBlock.speed") }}
      </legend>
      <p class="meta">
        {{ t("actors.editor.speedsHint") }}
      </p>
      <div class="grid gap-3 md:grid-cols-3">
        <div
          v-for="mode in MOVEMENT_MODES"
          :key="mode"
          class="flex flex-col gap-1"
        >
          <FormField
            v-slot="f"
            :label="rules.movementMode(mode)"
            name="speeds"
            :error="error(`speeds.${mode}`)"
          >
            <DistanceInput
              :id="f.id"
              v-model="form.speeds[mode].feet"
              :invalid="f.invalid"
              :aria-describedby="f.describedby"
            />
          </FormField>
          <CheckBox
            v-if="mode === 'FLY'"
            v-model="form.speeds.FLY.hover"
            :disabled="!form.speeds.FLY.feet.trim()"
            :label="t('actors.editor.hover')"
          />
        </div>
      </div>
    </fieldset>

    <fieldset class="flex flex-col gap-3">
      <legend class="text-sm font-semibold text-ink">
        {{ t("actors.statBlock.senses") }}
      </legend>
      <p class="meta">
        {{ t("actors.editor.sensesHint") }}
      </p>
      <div
        v-for="sense in SENSES"
        :key="sense"
        class="grid gap-3 md:grid-cols-[12rem_minmax(0,1fr)]"
      >
        <FormField
          v-slot="f"
          :label="rules.sense(sense)"
          name="senses"
          :error="error(`senses.${sense}`)"
        >
          <DistanceInput
            :id="f.id"
            v-model="form.senses[sense].feet"
            :invalid="f.invalid"
            :aria-describedby="f.describedby"
          />
        </FormField>
        <FormField
          v-if="form.senses[sense].feet.trim()"
          v-slot="f"
          :label="t('actors.editor.note')"
          :hint="t('actors.editor.senseNoteHint')"
        >
          <TextInput
            :id="f.id"
            v-model="form.senses[sense].note"
            :aria-describedby="f.describedby"
          />
        </FormField>
      </div>
    </fieldset>

    <fieldset class="flex flex-col gap-3">
      <legend class="text-sm font-semibold text-ink">
        {{ t("actors.statBlock.languages") }}
      </legend>
      <div class="grid grid-cols-[repeat(auto-fill,minmax(min(100%,10rem),1fr))] gap-x-4">
        <CheckBox
          v-for="code in languageCodes"
          :key="code"
          :model-value="!!chosenLanguage(code)"
          :label="rules.language(code)"
          @update:model-value="(on: boolean) => toggleLanguage(code, on)"
        />
      </div>
      <div
        v-if="form.languages.entries.length"
        class="flex flex-col"
      >
        <p class="meta">
          {{ t("actors.editor.understandsOnlyHint") }}
        </p>
        <div class="grid grid-cols-[repeat(auto-fill,minmax(min(100%,10rem),1fr))] gap-x-4">
          <CheckBox
            v-for="entry in form.languages.entries"
            :key="entry.code"
            v-model="entry.understandsOnly"
            :label="t('actors.editor.understandsOnly', { language: rules.language(entry.code) })"
          />
        </div>
      </div>
      <div class="grid gap-4 md:grid-cols-[12rem_minmax(0,1fr)]">
        <FormField
          v-slot="f"
          :label="t('actors.editor.telepathy')"
          name="languages"
          :error="error('languages.telepathyFeet')"
        >
          <DistanceInput
            :id="f.id"
            v-model="form.languages.telepathyFeet"
            :invalid="f.invalid"
            :aria-describedby="f.describedby"
          />
        </FormField>
        <FormField
          v-slot="f"
          :label="t('actors.editor.note')"
          :hint="t('actors.editor.languageNoteHint')"
          :error="error('languages.note')"
        >
          <TextInput
            :id="f.id"
            v-model="form.languages.note"
            :invalid="f.invalid"
            :aria-describedby="f.describedby"
          />
        </FormField>
      </div>
    </fieldset>

    <fieldset class="flex flex-col gap-3">
      <legend class="text-sm font-semibold text-ink">
        {{ t("actors.editor.damageDefenses") }}
      </legend>
      <p class="meta">
        {{ t("actors.editor.damageDefensesHint") }}
      </p>
      <div class="grid gap-2 md:grid-cols-2">
        <div
          v-for="damage in DAMAGE_TYPES"
          :key="damage"
          class="grid grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)] items-center gap-x-3 gap-y-2"
        >
          <span>{{ rules.damageType(damage) }}</span>
          <SelectInput
            v-model="form.defenses.damage[damage].type"
            :options="defenseOptions"
            :aria-label="t('actors.editor.defenseAgainst', { damage: rules.damageType(damage) })"
          />
          <TextInput
            v-if="form.defenses.damage[damage].type"
            v-model="form.defenses.damage[damage].note"
            class="col-span-2"
            :placeholder="t('actors.editor.defenseNotePlaceholder')"
            :aria-label="t('actors.editor.defenseNote', { damage: rules.damageType(damage) })"
            :invalid="!!error(`defenses.${damage}`)"
          />
        </div>
      </div>
    </fieldset>

    <fieldset class="flex flex-col gap-2">
      <legend class="text-sm font-semibold text-ink">
        {{ t("actors.defenseTypes.CONDITION_IMMUNITY") }}
      </legend>
      <div class="grid grid-cols-[repeat(auto-fill,minmax(min(100%,10rem),1fr))] gap-x-4">
        <CheckBox
          v-for="condition in CONDITIONS"
          :key="condition"
          v-model="form.defenses.conditions[condition].immune"
          :label="rules.condition(condition)"
        />
      </div>
    </fieldset>
  </div>
</template>
