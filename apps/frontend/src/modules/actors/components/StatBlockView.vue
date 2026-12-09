<script setup lang="ts">
/**
 * A whole stat block for game master and editors (monsters, persons): type line, armor class, hit
 * points, speed and initiative as tiles, the six abilities with modifier, then saving throws,
 * skills, defenses, senses, languages and the owner's rank (challenge rating or level, `rank`) as
 * lines, and the traits and actions. Computed values come from `block.derived` (the API's, or the
 * editor's own while typing); distances in the campaign's unit.
 */
import { computed } from "vue";

import StatTile from "@/components/data/StatTile.vue";
import { useAppI18n } from "@/core/i18n";
import { useFormat } from "@/core/i18n/format";
import { useRuleLabels } from "@/core/rules/ruleLabels";
import { ABILITIES } from "@/core/rules/vocabulary";

import { useStatBlockFormat } from "../format";
import type { StatBlock } from "../model";
import StatBlockTraits from "./StatBlockTraits.vue";

const props = defineProps<{
  block: Omit<StatBlock, "version">;
  /** The owner's rank as the last line ("Herausforderung 1/4 (50 EP), Übungsbonus +2"); none without. */
  rank?: { label: string; text: string } | null;
}>();

// i18n-dynamic: actors.defenseTypes.*, actors.abilityShort.*
const { t } = useAppI18n();
const format = useFormat();
const rules = useRuleLabels();
const statFormat = useStatBlockFormat();

const derived = computed(() => props.block.derived);
const savingThrows = computed(() =>
  ABILITIES.filter((ability) => {
    const entry = props.block.abilities[ability];
    return entry.savingThrowProficient || entry.savingThrowOverride !== null;
  }).map((ability) => `${rules.ability(ability)} ${statFormat.signed(derived.value.abilities[ability].savingThrow)}`),
);
const skills = computed(() => derived.value.skills.map((entry) => `${rules.skill(entry.skill)} ${statFormat.signed(entry.bonus)}`));
const hitPoints = computed(() => {
  const value = derived.value.hitPoints;
  if (value === null) return "–";
  const formula = props.block.combat.hitPointFormula;
  return formula ? t("actors.statBlock.hitPointsWithFormula", { value, formula: formula.replace("d", t("actors.statBlock.dieLetter")) }) : String(value);
});
const lines = computed(() => [
  ...(savingThrows.value.length ? [{ key: "saves", label: t("actors.statBlock.savingThrows"), text: format.list(savingThrows.value) }] : []),
  ...(skills.value.length ? [{ key: "skills", label: t("actors.statBlock.skills"), text: format.list(skills.value) }] : []),
  ...statFormat.defenses(props.block.defenses).map((entry) => ({
    key: entry.type,
    label: t(`actors.defenseTypes.${entry.type}`),
    text: entry.text,
  })),
  { key: "senses", label: t("actors.statBlock.senses"), text: statFormat.senses(props.block.senses, derived.value.passivePerception) },
  { key: "languages", label: t("actors.statBlock.languages"), text: statFormat.languages(props.block.languages) },
  ...(props.rank ? [{ key: "rank", ...props.rank }] : []),
]);
</script>

<template>
  <div class="statblock grid gap-4 rounded-card border border-line bg-parchment-card px-4 py-4">
    <p class="text-[0.9375rem] text-ink-2 italic">
      {{ statFormat.typeLine(block) }}
    </p>
    <div class="grid grid-cols-2 gap-2 @md:grid-cols-4">
      <StatTile
        :label="t('actors.statBlock.armorClass')"
        :value="String(derived.armorClass)"
        :hint="block.combat.armorClassNote ?? undefined"
      />
      <StatTile
        :label="t('actors.statBlock.hitPoints')"
        :value="hitPoints"
      />
      <StatTile
        :label="t('actors.statBlock.speed')"
        :value="block.speeds.length ? statFormat.speeds(block.speeds) : '–'"
      />
      <StatTile
        :label="t('actors.statBlock.initiative')"
        :value="statFormat.signed(derived.initiative)"
      />
    </div>

    <table class="w-full table-fixed text-center">
      <caption class="sr-only">
        {{ t("actors.statBlock.abilities") }}
      </caption>
      <thead>
        <tr class="text-[0.8125rem] text-ink-2">
          <th
            v-for="ability in ABILITIES"
            :key="ability"
            scope="col"
            class="font-semibold uppercase"
          >
            <abbr :title="rules.ability(ability)">{{ t(`actors.abilityShort.${ability}`) }}</abbr>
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
            <span class="block text-[0.875rem] text-ink-2">{{ statFormat.signed(derived.abilities[ability].modifier) }}</span>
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

    <StatBlockTraits
      v-if="block.traits.length"
      :traits="block.traits"
      :legendary-actions="block.combat.legendaryActions"
      plain-traits
    />
  </div>
</template>
