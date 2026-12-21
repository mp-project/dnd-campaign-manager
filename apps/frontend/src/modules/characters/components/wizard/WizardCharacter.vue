<script setup lang="ts">
/** The character as it grows in the wizard: who it is so far, the values that follow from it and its trained skills. */
import { computed } from "vue";

import { useAppI18n } from "@/core/i18n";
import { useFormat } from "@/core/i18n/format";
import { useRuleLabels } from "@/core/rules/ruleLabels";
import { useDistance } from "@/modules/campaign-settings/distance";

import { modifierOf, signed } from "../../build";
import type { CharacterBuilder } from "../../characterBuild";

const props = defineProps<{ builder: CharacterBuilder; name: string; identity: string }>();

const { t } = useAppI18n();
const { list } = useFormat();
const rules = useRuleLabels();
const distance = useDistance();

const hasClass = computed(() => props.builder.build.classes.length > 0);
const values = computed(() => {
  const sheet = props.builder.sheet;
  return [
    { label: t("characters.sheet.armorClass"), value: sheet && hasClass.value ? String(sheet.armorClass.value) : "–" },
    { label: t("characters.sheet.hitPoints"), value: sheet && hasClass.value ? String(sheet.hitPoints.max.value) : "–" },
    { label: t("characters.sheet.values.speed"), value: sheet?.speed.walk && props.builder.build.species ? distance.format(sheet.speed.walk.value) : "–" },
  ];
});
const skills = computed(() => (props.builder.sheet?.skills ?? []).filter((row) => row.proficiency !== "NONE").map((row) => rules.skill(row.skill)));
</script>

<template>
  <div
    class="flex flex-col gap-4"
    :aria-busy="builder.fetching"
  >
    <div>
      <p class="font-heading text-[1.25rem] leading-tight font-bold text-heading">
        {{ name.trim() || t("characters.guide.unnamed") }}
      </p>
      <p class="text-[0.9375rem] text-ink-2">
        {{ identity || t("characters.guide.nothingYet") }}
      </p>
    </div>
    <dl class="flex flex-col text-[0.9375rem]">
      <div
        v-for="entry in values"
        :key="entry.label"
        class="flex items-baseline justify-between gap-2 border-b border-line py-1"
      >
        <dt class="text-ink-2">
          {{ entry.label }}
        </dt>
        <dd class="num font-semibold">
          {{ entry.value }}
        </dd>
      </div>
    </dl>
    <dl
      v-if="builder.sheet"
      class="flex flex-col text-[0.9375rem]"
    >
      <div
        v-for="row in builder.sheet.abilities"
        :key="row.ability"
        class="flex items-baseline justify-between gap-2 border-b border-line py-1"
      >
        <dt class="text-ink-2">
          {{ rules.ability(row.ability) }}
        </dt>
        <dd class="num">
          <span class="font-semibold">{{ row.score }}</span> <span class="meta inline-block w-8 text-right">{{ signed(modifierOf(row.score)) }}</span>
        </dd>
      </div>
    </dl>
    <p
      v-if="skills.length"
      class="text-[0.875rem] text-ink-2"
    >
      <span class="font-semibold text-ink">{{ t("characters.sheet.skills") }}:</span> {{ list(skills) }}
    </p>
  </div>
</template>
