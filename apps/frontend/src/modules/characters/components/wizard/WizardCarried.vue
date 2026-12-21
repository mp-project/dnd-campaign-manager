<script setup lang="ts">
/** What was taken over from a filled PDF sheet, and what of it needs a choice by hand or has no place. */
import { computed } from "vue";

import InfoNote from "@/components/page/InfoNote.vue";
import { useAppI18n } from "@/core/i18n";
import { useFormat } from "@/core/i18n/format";
import { useRuleLabels } from "@/core/rules/ruleLabels";

import type { CarriedSheet } from "../../carriedSheet";

const props = defineProps<{
  carried: CarriedSheet;
  /** What still waits for a choice by hand. */
  open: CarriedSheet["open"];
  /** Lines nothing in the compendium fits. */
  lost: readonly string[];
  speciesTerm: string;
  increasesOpen: boolean;
  maxHitPoints: number | null;
}>();

const { t } = useAppI18n();
const { list, number } = useFormat();
const rules = useRuleLabels();

const taken = computed(() => {
  const { items, coins, experience, hitPoints } = props.carried;
  const purse = Object.entries(coins).map(([currency, amount]) => `${number(amount ?? 0)} ${rules.currency(currency)}`);
  return [
    ...(items.length ? [t("characters.template.items", items.length, { count: items.length })] : []),
    ...(purse.length ? [list(purse)] : []),
    ...(experience ? [t("characters.template.experience", { count: number(experience) })] : []),
    ...(hitPoints.current !== null && props.maxHitPoints ? [t("characters.template.hitPoints", { current: Math.min(hitPoints.current, props.maxHitPoints), max: props.maxHitPoints })] : []),
  ].join(" · ");
});
</script>

<template>
  <div class="flex flex-col gap-3">
    <InfoNote>
      <p>{{ t("characters.template.filled") }}</p>
      <p
        v-if="taken"
        class="mt-1 font-semibold"
      >
        {{ taken }}
      </p>
      <p
        v-if="increasesOpen"
        class="mt-1"
      >
        {{ t("characters.template.increases") }}
      </p>
    </InfoNote>
    <InfoNote
      v-if="open.length"
      tone="warn"
    >
      <p>{{ t("characters.template.openTitle") }}</p>
      <ul class="mt-1 list-disc pl-5">
        <li
          v-for="entry in open"
          :key="entry.field + entry.text"
        >
          <!-- i18n-dynamic: characters.template.open.* -->
          {{ t(`characters.template.open.${entry.field}`, { text: entry.text, species: speciesTerm }) }}
        </li>
      </ul>
    </InfoNote>
    <InfoNote
      v-if="lost.length"
      tone="warn"
    >
      <p>{{ t("characters.template.lost") }}</p>
      <ul class="mt-1 list-disc pl-5">
        <li
          v-for="(line, index) in lost"
          :key="index"
        >
          {{ line }}
        </li>
      </ul>
    </InfoNote>
  </div>
</template>
