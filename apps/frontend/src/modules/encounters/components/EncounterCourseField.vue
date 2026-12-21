<script setup lang="ts">
/**
 * How the encounter unfolds and what the group faces: phases (name and text, moved up and down;
 * their order is the order they happen) and checks (an ability and/or skill against a difficulty
 * class, or only a note). Players never see either.
 */
import { computed } from "vue";

import BaseButton from "@/components/base/BaseButton.vue";
import FormField from "@/components/base/FormField.vue";
import IconButton from "@/components/base/IconButton.vue";
import SelectInput from "@/components/base/SelectInput.vue";
import TextArea from "@/components/base/TextArea.vue";
import TextInput from "@/components/base/TextInput.vue";
import { useAppI18n } from "@/core/i18n";
import { useRuleLabels } from "@/core/rules/ruleLabels";
import { ABILITIES, SKILL_ABILITIES, SKILLS } from "@/core/rules/vocabulary";

import { blankChallenge, blankPhase, type ChallengeRow, type EncounterForm } from "../encounterEditing";

const form = defineModel<EncounterForm>("form", { required: true });
const props = defineProps<{ errors: Record<string, string> }>();

const { t } = useAppI18n();
const rules = useRuleLabels();
const error = (path: string) => props.errors[path] ?? "";

const abilityOptions = computed(() => [
  { value: "" as const, label: t("encounters.editor.noAbility") },
  ...ABILITIES.map((value) => ({ value, label: rules.ability(value) })),
]);
const skillOptions = computed(() => [
  { value: "" as const, label: t("encounters.editor.noSkill") },
  // By name in the reader's language, so a skill is found where one looks for it.
  ...SKILLS.map((value) => ({ value, label: rules.skill(value) })).sort((a, b) => a.label.localeCompare(b.label)),
]);

/** Choosing a skill without an ability takes the skill's own. */
function chooseSkill(challenge: ChallengeRow, skill: ChallengeRow["skill"]): void {
  challenge.skill = skill;
  if (skill && !challenge.ability) challenge.ability = SKILL_ABILITIES[skill];
}

function movePhase(index: number, by: -1 | 1): void {
  const phases = [...form.value.phases];
  const [phase] = phases.splice(index, 1);
  if (!phase) return;
  phases.splice(index + by, 0, phase);
  form.value.phases = phases;
}
</script>

<template>
  <div class="flex flex-col gap-8">
    <fieldset class="flex min-w-0 flex-col gap-3">
      <legend class="text-sm font-semibold text-ink">
        {{ t("encounters.editor.phases") }}
      </legend>
      <p class="meta">
        {{ t("encounters.editor.phasesHint") }}
      </p>
      <p
        v-if="error('phases')"
        class="text-danger"
        role="alert"
      >
        {{ error("phases") }}
      </p>
      <p
        v-if="!form.phases.length"
        class="text-ink-2"
      >
        {{ t("encounters.editor.noPhases") }}
      </p>
      <div
        v-for="(phase, index) in form.phases"
        :key="phase.key"
        class="card-sunk flex flex-col gap-3 p-3"
      >
        <div class="flex items-start gap-2">
          <FormField
            v-slot="f"
            :label="t('encounters.editor.phase', { n: index + 1 })"
            name="phases"
            required
            :error="error(`phases.${phase.key}.name`)"
            class="min-w-0 flex-1"
          >
            <TextInput
              :id="f.id"
              v-model="phase.name"
              :invalid="f.invalid"
              :aria-describedby="f.describedby"
              :aria-required="f.required || undefined"
            />
          </FormField>
          <div class="mt-7 flex shrink-0">
            <IconButton
              icon="ui-chevron-up"
              size="sm"
              :label="t('encounters.editor.moveUp', { n: index + 1 })"
              :disabled="index === 0"
              @click="movePhase(index, -1)"
            />
            <IconButton
              icon="ui-chevron-down"
              size="sm"
              :label="t('encounters.editor.moveDown', { n: index + 1 })"
              :disabled="index === form.phases.length - 1"
              @click="movePhase(index, 1)"
            />
            <IconButton
              icon="aktion-loeschen"
              size="sm"
              :label="t('encounters.editor.removePhase', { n: index + 1 })"
              @click="form.phases = form.phases.filter((entry) => entry.key !== phase.key)"
            />
          </div>
        </div>
        <FormField
          v-slot="f"
          :label="t('encounters.editor.phaseText')"
          name="phases"
          :error="error(`phases.${phase.key}.text`)"
        >
          <TextArea
            :id="f.id"
            v-model="phase.text"
            :rows="3"
            :invalid="f.invalid"
            :aria-describedby="f.describedby"
          />
        </FormField>
      </div>
      <BaseButton
        icon="aktion-hinzufuegen"
        size="sm"
        class="self-start"
        @click="form.phases = [...form.phases, blankPhase(form.phases)]"
      >
        {{ t("encounters.editor.addPhase") }}
      </BaseButton>
    </fieldset>

    <fieldset class="flex min-w-0 flex-col gap-3">
      <legend class="text-sm font-semibold text-ink">
        {{ t("encounters.editor.challenges") }}
      </legend>
      <p class="meta">
        {{ t("encounters.editor.challengesHint") }}
      </p>
      <p
        v-if="error('challenges')"
        class="text-danger"
        role="alert"
      >
        {{ error("challenges") }}
      </p>
      <p
        v-if="!form.challenges.length"
        class="text-ink-2"
      >
        {{ t("encounters.editor.noChallenges") }}
      </p>
      <div
        v-for="(challenge, index) in form.challenges"
        :key="challenge.key"
        class="card-sunk flex flex-col gap-3 p-3"
      >
        <div class="flex items-start gap-2">
          <FormField
            v-slot="f"
            :label="t('encounters.editor.challenge', { n: index + 1 })"
            name="challenges"
            required
            :error="error(`challenges.${challenge.key}.name`)"
            class="min-w-0 flex-1"
          >
            <TextInput
              :id="f.id"
              v-model="challenge.name"
              :placeholder="t('encounters.editor.challengePlaceholder')"
              :invalid="f.invalid"
              :aria-describedby="f.describedby"
              :aria-required="f.required || undefined"
            />
          </FormField>
          <IconButton
            icon="aktion-loeschen"
            size="sm"
            class="mt-7"
            :label="t('encounters.editor.removeChallenge', { n: index + 1 })"
            @click="form.challenges = form.challenges.filter((entry) => entry.key !== challenge.key)"
          />
        </div>
        <div class="grid gap-4 md:grid-cols-[1fr_1fr_6rem]">
          <FormField
            v-slot="f"
            :label="t('encounters.editor.skill')"
            name="challenges"
          >
            <SelectInput
              :id="f.id"
              :model-value="challenge.skill"
              :options="skillOptions"
              @update:model-value="chooseSkill(challenge, ($event ?? '') as ChallengeRow['skill'])"
            />
          </FormField>
          <FormField
            v-slot="f"
            :label="t('encounters.editor.ability')"
            name="challenges"
          >
            <SelectInput
              :id="f.id"
              v-model="challenge.ability"
              :options="abilityOptions"
            />
          </FormField>
          <FormField
            v-slot="f"
            :label="t('encounters.editor.dc')"
            name="challenges"
            :error="error(`challenges.${challenge.key}.dc`)"
          >
            <TextInput
              :id="f.id"
              v-model="challenge.dc"
              inputmode="numeric"
              :invalid="f.invalid"
              :aria-describedby="f.describedby"
            />
          </FormField>
        </div>
        <FormField
          v-slot="f"
          :label="t('encounters.editor.challengeNote')"
          name="challenges"
          :error="error(`challenges.${challenge.key}.note`)"
        >
          <TextInput
            :id="f.id"
            v-model="challenge.note"
            :invalid="f.invalid"
            :aria-describedby="f.describedby"
          />
        </FormField>
      </div>
      <BaseButton
        icon="aktion-hinzufuegen"
        size="sm"
        class="self-start"
        @click="form.challenges = [...form.challenges, blankChallenge(form.challenges)]"
      >
        {{ t("encounters.editor.addChallenge") }}
      </BaseButton>
    </fieldset>
  </div>
</template>
