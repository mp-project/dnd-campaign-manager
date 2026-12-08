<script setup lang="ts">
/**
 * A monster's whole stat block for game master and editors: type line, armor class, hit points,
 * speed and initiative as tiles, the six abilities with modifier and saving throw, then saving
 * throws, skills, defenses, senses, languages and challenge rating as lines, and the traits and
 * actions. Computed values come from the API (`derived`); distances in the campaign's unit.
 */
import { computed } from "vue";

import StatTile from "@/components/data/StatTile.vue";
import { useAppI18n } from "@/core/i18n";
import { useFormat } from "@/core/i18n/format";
import { useRuleLabels } from "@/core/rules/ruleLabels";
import { ABILITIES } from "@/core/rules/vocabulary";

import type { StatBlock } from "../api";
import { useMonsterFormat } from "../format";
import MonsterTraits from "./MonsterTraits.vue";

const props = defineProps<{
  block: StatBlock;
  challengeRating: string;
  experience: number;
}>();

// i18n-dynamic: monsters.defenseTypes.*, monsters.abilityShort.*
const { t } = useAppI18n();
const format = useFormat();
const rules = useRuleLabels();
const monsterFormat = useMonsterFormat();

const derived = computed(() => props.block.derived);
const savingThrows = computed(() =>
  ABILITIES.filter((ability) => {
    const entry = props.block.abilities[ability];
    return entry.savingThrowProficient || entry.savingThrowOverride !== null;
  }).map((ability) => `${rules.ability(ability)} ${monsterFormat.signed(derived.value.abilities[ability].savingThrow)}`),
);
const skills = computed(() => derived.value.skills.map((entry) => `${rules.skill(entry.skill)} ${monsterFormat.signed(entry.bonus)}`));
const hitPoints = computed(() => {
  const value = derived.value.hitPoints;
  if (value === null) return "–";
  const formula = props.block.combat.hitPointFormula;
  return formula ? t("monsters.statBlock.hitPointsWithFormula", { value, formula: formula.replace("d", t("monsters.statBlock.dieLetter")) }) : String(value);
});
const lines = computed(() => [
  ...(savingThrows.value.length ? [{ key: "saves", label: t("monsters.statBlock.savingThrows"), text: format.list(savingThrows.value) }] : []),
  ...(skills.value.length ? [{ key: "skills", label: t("monsters.statBlock.skills"), text: format.list(skills.value) }] : []),
  ...monsterFormat.defenses(props.block.defenses).map((entry) => ({
    key: entry.type,
    label: t(`monsters.defenseTypes.${entry.type}`),
    text: entry.text,
  })),
  { key: "senses", label: t("monsters.statBlock.senses"), text: monsterFormat.senses(props.block.senses, derived.value.passivePerception) },
  { key: "languages", label: t("monsters.statBlock.languages"), text: monsterFormat.languages(props.block.languages) },
  {
    key: "challenge",
    label: t("monsters.statBlock.challenge"),
    text: t("monsters.statBlock.challengeValue", {
      challenge: monsterFormat.challenge(props.challengeRating, props.experience),
      bonus: monsterFormat.signed(derived.value.proficiencyBonus),
    }),
  },
]);
</script>

<template>
  <div class="statblock grid gap-4 rounded-card border border-line bg-parchment-card px-4 py-4">
    <p class="text-[0.9375rem] text-ink-2 italic">
      {{ monsterFormat.typeLine(block) }}
    </p>
    <div class="grid grid-cols-2 gap-2 @md:grid-cols-4">
      <StatTile
        :label="t('monsters.statBlock.armorClass')"
        :value="String(derived.armorClass)"
        :hint="block.combat.armorClassNote ?? undefined"
      />
      <StatTile
        :label="t('monsters.statBlock.hitPoints')"
        :value="hitPoints"
      />
      <StatTile
        :label="t('monsters.statBlock.speed')"
        :value="block.speeds.length ? monsterFormat.speeds(block.speeds) : '–'"
      />
      <StatTile
        :label="t('monsters.statBlock.initiative')"
        :value="monsterFormat.signed(derived.initiative)"
      />
    </div>

    <table class="w-full table-fixed text-center">
      <caption class="sr-only">
        {{ t("monsters.statBlock.abilities") }}
      </caption>
      <thead>
        <tr class="text-[0.8125rem] text-ink-2">
          <th
            v-for="ability in ABILITIES"
            :key="ability"
            scope="col"
            class="font-semibold uppercase"
          >
            <abbr :title="rules.ability(ability)">{{ t(`monsters.abilityShort.${ability}`) }}</abbr>
          </th>
        </tr>
      </thead>
      <tbody>
        <tr class="num">
          <td
            v-for="ability in ABILITIES"
            :key="ability"
          >
            <span class="block text-[1.0625rem] font-semibold">{{ derived.abilities[ability].score }}</span>
            <span class="block text-[0.875rem] text-ink-2">{{ monsterFormat.signed(derived.abilities[ability].modifier) }}</span>
          </td>
        </tr>
      </tbody>
    </table>

    <dl class="grid gap-1 text-[0.9375rem]">
      <div
        v-for="line in lines"
        :key="line.key"
      >
        <dt class="inline font-semibold">
          {{ line.label }}
        </dt>
        <dd class="inline">
          {{ " " }}{{ line.text }}
        </dd>
      </div>
    </dl>

    <MonsterTraits
      v-if="block.traits.length"
      :traits="block.traits"
      :legendary-actions="block.combat.legendaryActions"
      plain-traits
    />
  </div>
</template>
