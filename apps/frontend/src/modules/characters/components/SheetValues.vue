<script setup lang="ts">
/**
 * The sheet's abilities, each with its saving throw and skills, computed by the server; the
 * strongest one stands out. With `editable` a
 * value opens the value editor to set an own value (an override, marked) or go back to the computed
 * one, and an ability score changes its base.
 */
import { computed, toRef } from "vue";

import EditableValue from "@/components/base/EditableValue.vue";
import { useAppI18n } from "@/core/i18n";
import { useRuleLabels } from "@/core/rules/ruleLabels";
import { type Ability } from "@/core/rules/vocabulary";
import { editValues } from "@/core/ui/valueEditor";

import type { FullCharacter } from "../api";
import { signed } from "../build";
import { useValueOverride } from "../valueOverride";

const props = defineProps<{ character: FullCharacter; editable: boolean }>();
const { t } = useAppI18n();
const rules = useRuleLabels();
const { editing, edit } = useValueOverride(toRef(props, "character") as never);

const sheet = computed(() => props.character.computed.sheet);
const abilities = computed(() => {
  const best = Math.max(...sheet.value.abilities.map((row) => row.score));
  return sheet.value.abilities.map((row) => ({
    ...row,
    strongest: row.score === best,
    save: sheet.value.savingThrows.find((save) => save.ability === row.ability),
    skills: sheet.value.skills.filter((skill) => skill.ability === row.ability),
  }));
});

function editAbility(anchor: HTMLElement, ability: Ability): void {
  editValues(anchor, {
    title: rules.ability(ability),
    hint: t("characters.sheet.abilityHint"),
    fields: [{ key: "value", label: t("characters.sheet.baseScore"), type: "number", value: props.character.abilities[ability], min: 1, max: 30 }],
    onSave: (values) => editing.patch({ abilities: { ...props.character.abilities, [ability]: Number(values.value) } }),
  });
}
</script>

<template>
  <div class="@container">
    <ul
      class="grid gap-3 @4xl:grid-cols-2"
      :aria-label="t('characters.sheet.abilities')"
    >
      <li
        v-for="row in abilities"
        :key="row.ability"
        class="card flex gap-4 p-3 shadow-soft"
        :class="row.strongest && 'border-gold'"
      >
        <div class="flex w-20 shrink-0 flex-col items-center">
          <EditableValue
            :editable="editable"
            :label="t('characters.sheet.editAbility', { ability: rules.ability(row.ability) })"
            @edit="editAbility($event, row.ability)"
          >
            <span
              class="crest relative flex h-28 w-20 flex-col items-center pt-4"
              :class="row.strongest ? 'text-parchment-card' : 'text-ink'"
            >
              <svg
                viewBox="0 0 80 112"
                class="absolute inset-0 size-full"
                aria-hidden="true"
              >
                <path
                  d="M4 4h72v74c0 14-18 22-36 30C22 100 4 92 4 78Z"
                  :fill="row.strongest ? 'var(--color-primary)' : 'var(--color-parchment-sunk)'"
                  stroke="var(--color-gold)"
                  stroke-width="2"
                />
                <path
                  d="M9 9h62v68c0 11-15 18-31 25C24 95 9 88 9 77Z"
                  fill="none"
                  stroke="var(--color-gold)"
                  stroke-opacity="0.5"
                />
              </svg>
              <span class="relative font-display text-[2rem] leading-none font-semibold">{{ signed(row.modifier) }}</span>
              <span class="relative mt-2 flex size-9 items-center justify-center rounded-full border border-gold bg-parchment-card text-[1.0625rem] font-semibold text-ink tabular-nums">{{ row.score }}</span>
            </span>
          </EditableValue>
          <span
            v-if="row.increase"
            class="meta"
          >{{ t("characters.sheet.baseAndIncrease", { base: row.base, increase: signed(row.increase) }) }}</span>
        </div>
        <div class="min-w-0 flex-1">
          <div class="flex flex-wrap items-center justify-between gap-x-3 border-b border-gold/60 pb-1">
            <h3 class="font-heading text-[1.125rem] font-bold text-brand">
              {{ rules.ability(row.ability) }}
            </h3>
            <div
              v-if="row.save"
              class="flex items-center gap-2"
            >
              <span
                class="mark"
                :class="row.save.proficient && 'is-proficient'"
                aria-hidden="true"
              />
              <span>{{ t("characters.sheet.savingThrow") }}</span>
              <span
                v-if="row.save.proficient"
                class="sr-only"
              >{{ t("characters.sheet.proficient") }}</span>
              <EditableValue
                :editable="editable"
                :label="t('characters.sheet.editValue', { value: t('characters.sheet.savingThrowOf', { ability: rules.ability(row.ability) }) })"
                @edit="edit($event, t('characters.sheet.savingThrowOf', { ability: rules.ability(row.ability) }), row.save!, (value) => editing.overrideIn('savingThrows', row.ability, value), { min: -20, max: 30 })"
              >
                <span
                  class="font-semibold tabular-nums"
                  :class="row.save.overridden && 'underline decoration-dotted'"
                >{{ signed(row.save.value) }}</span>
              </EditableValue>
            </div>
          </div>
          <ul class="mt-1 grid gap-x-6 @md:grid-cols-2">
            <li
              v-for="skill in row.skills"
              :key="skill.skill"
              class="flex items-center gap-2 py-1"
              :class="skill.proficiency === 'NONE' ? 'text-ink-2' : 'font-medium'"
            >
              <span
                class="mark"
                :class="{ 'is-proficient': skill.proficiency !== 'NONE', 'is-expert': skill.proficiency === 'EXPERTISE' }"
                aria-hidden="true"
              />
              <span class="min-w-0 flex-1 leading-tight hyphens-auto">{{ rules.skill(skill.skill) }}</span>
              <span
                v-if="skill.proficiency !== 'NONE'"
                class="sr-only"
              >
                <!-- i18n-dynamic: characters.sheet.proficiency.* -->
                {{ t(`characters.sheet.proficiency.${skill.proficiency}` as never) }}
              </span>
              <EditableValue
                :editable="editable"
                :label="t('characters.sheet.editValue', { value: rules.skill(skill.skill) })"
                @edit="edit($event, rules.skill(skill.skill), skill, (value) => editing.overrideIn('skills', skill.skill, value), { min: -20, max: 30 })"
              >
                <span
                  class="tabular-nums"
                  :class="skill.overridden && 'underline decoration-dotted'"
                >{{ signed(skill.value) }}</span>
              </EditableValue>
            </li>
          </ul>
        </div>
      </li>
    </ul>
    <p class="meta mt-3 flex flex-wrap items-center gap-x-4 gap-y-1">
      <span class="inline-flex items-center gap-1.5"><span class="mark is-proficient" />{{ t("characters.sheet.proficiency.PROFICIENT") }}</span>
      <span class="inline-flex items-center gap-1.5"><span class="mark is-proficient is-expert" />{{ t("characters.sheet.proficiency.EXPERTISE") }}</span>
    </p>
  </div>
</template>

<style scoped>
.crest svg {
  filter: drop-shadow(0 2px 3px color-mix(in srgb, var(--color-navy-950) 20%, transparent));
}
.mark {
  flex-shrink: 0;
  width: 0.625rem;
  height: 0.625rem;
  rotate: 45deg;
  border: 1.5px solid var(--color-line-strong);
}
.mark.is-proficient {
  border-color: var(--color-gold);
  background: var(--color-gold);
}
.mark.is-expert {
  background: var(--color-primary);
  box-shadow: 0 0 0 1.5px var(--color-parchment-card), 0 0 0 3px var(--color-gold);
}
</style>
