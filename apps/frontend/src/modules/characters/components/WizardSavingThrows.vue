<script setup lang="ts">
/**
 * The saving throws of the build so far, the ones with the proficiency bonus marked. Nothing to
 * choose: the starting class sets them, features may add more.
 */
import { computed } from "vue";

import { useAppI18n } from "@/core/i18n";
import { useRuleLabels } from "@/core/rules/ruleLabels";

import type { CharacterSheet } from "../api";
import { PROFICIENCY_MARK, signed } from "../build";

const props = defineProps<{ sheet: CharacterSheet }>();

const { t } = useAppI18n();
const rules = useRuleLabels();
const proficient = computed(() => props.sheet.savingThrows.some((row) => row.proficient));
</script>

<template>
  <section
    v-if="proficient"
    class="card-sunk flex flex-col gap-2 p-3"
  >
    <h3 class="font-semibold">
      {{ t("characters.sheet.savingThrows") }}
    </h3>
    <p class="text-[0.875rem] text-ink-2">
      {{ t("characters.wizard.savingThrowsHint", { bonus: signed(sheet.proficiencyBonus.value) }) }}
    </p>
    <ul class="grid grid-cols-2 gap-x-6 gap-y-1 @md:grid-cols-3">
      <li
        v-for="row in sheet.savingThrows"
        :key="row.ability"
        class="flex items-center justify-between gap-2"
        :class="row.proficient ? 'font-semibold' : 'text-ink-2'"
      >
        <span>
          <span
            aria-hidden="true"
            class="mr-1.5 text-earth"
          >{{ row.proficient ? PROFICIENCY_MARK.PROFICIENT : PROFICIENCY_MARK.NONE }}</span>{{ rules.ability(row.ability) }}
          <span
            v-if="row.proficient"
            class="sr-only"
          >{{ t("characters.sheet.proficient") }}</span>
        </span>
        <span>{{ signed(row.value) }}</span>
      </li>
    </ul>
  </section>
</template>
