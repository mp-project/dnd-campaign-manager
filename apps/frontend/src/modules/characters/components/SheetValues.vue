<script setup lang="ts">
/**
 * The sheet's ability scores, saving throws and skills, computed by the server. With `editable` a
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
import { PROFICIENCY_MARK, signed } from "../build";
import { useValueOverride } from "../valueOverride";

const props = defineProps<{ character: FullCharacter; editable: boolean }>();
const { t } = useAppI18n();
const rules = useRuleLabels();
const { editing, edit } = useValueOverride(toRef(props, "character") as never);

const sheet = computed(() => props.character.computed.sheet);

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
  <div class="@container flex flex-col gap-6">
    <section :aria-label="t('characters.sheet.abilities')">
      <!-- Two columns where three would squeeze the long names ("Geschicklichkeit"). -->
      <ul class="grid grid-cols-2 gap-2.5 @sm:grid-cols-3 @3xl:grid-cols-6">
        <li
          v-for="row in sheet.abilities"
          :key="row.ability"
          class="card-sunk flex flex-col items-center gap-1 p-3 text-center"
        >
          <span class="text-[0.8125rem] text-ink-2">{{ rules.ability(row.ability) }}</span>
          <EditableValue
            :editable="editable"
            :label="t('characters.sheet.editAbility', { ability: rules.ability(row.ability) })"
            @edit="editAbility($event, row.ability)"
          >
            <span class="font-display text-[1.75rem] leading-none">{{ signed(row.modifier) }}</span>
          </EditableValue>
          <span class="text-[0.9375rem]">{{ row.score }}</span>
          <span
            v-if="row.increase"
            class="meta"
          >{{ t("characters.sheet.baseAndIncrease", { base: row.base, increase: signed(row.increase) }) }}</span>
        </li>
      </ul>
    </section>

    <div class="grid gap-6 @2xl:grid-cols-[1fr_2fr]">
      <section>
        <h3 class="mb-2 font-semibold">
          {{ t("characters.sheet.savingThrows") }}
        </h3>
        <ul class="flex flex-col">
          <li
            v-for="row in sheet.savingThrows"
            :key="row.ability"
            class="flex items-center justify-between gap-2 border-b border-line py-1.5"
          >
            <span>
              <span
                aria-hidden="true"
                class="mr-2 text-earth"
              >{{ row.proficient ? PROFICIENCY_MARK.PROFICIENT : PROFICIENCY_MARK.NONE }}</span>
              {{ rules.ability(row.ability) }}
              <span
                v-if="row.proficient"
                class="sr-only"
              >{{ t("characters.sheet.proficient") }}</span>
            </span>
            <EditableValue
              :editable="editable"
              :label="t('characters.sheet.editValue', { value: rules.ability(row.ability) })"
              @edit="edit($event, t('characters.sheet.savingThrowOf', { ability: rules.ability(row.ability) }), row, (value) => editing.overrideIn('savingThrows', row.ability, value), { min: -20, max: 30 })"
            >
              <span :class="row.overridden && 'underline decoration-dotted'">{{ signed(row.value) }}</span>
            </EditableValue>
          </li>
        </ul>
      </section>
      <section>
        <h3 class="mb-2 font-semibold">
          {{ t("characters.sheet.skills") }}
        </h3>
        <ul class="grid gap-x-6 @xl:grid-cols-2">
          <li
            v-for="row in sheet.skills"
            :key="row.skill"
            class="flex items-center justify-between gap-2 border-b border-line py-1.5"
          >
            <span>
              <span
                aria-hidden="true"
                class="mr-2 text-earth"
              >{{ PROFICIENCY_MARK[row.proficiency] }}</span>
              {{ rules.skill(row.skill) }}
              <span class="meta">({{ rules.ability(row.ability) }})</span>
              <span
                v-if="row.proficiency !== 'NONE'"
                class="sr-only"
              >
                <!-- i18n-dynamic: characters.sheet.proficiency.* -->
                {{ t(`characters.sheet.proficiency.${row.proficiency}` as never) }}
              </span>
            </span>
            <EditableValue
              :editable="editable"
              :label="t('characters.sheet.editValue', { value: rules.skill(row.skill) })"
              @edit="edit($event, rules.skill(row.skill), row, (value) => editing.overrideIn('skills', row.skill, value), { min: -20, max: 30 })"
            >
              <span :class="row.overridden && 'underline decoration-dotted'">{{ signed(row.value) }}</span>
            </EditableValue>
          </li>
        </ul>
      </section>
    </div>
  </div>
</template>
