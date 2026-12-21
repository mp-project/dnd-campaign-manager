<script setup lang="ts">
/**
 * Point buy calculator (`/werkzeuge/point-buy`, `/en/tools/point-buy`): six abilities from 8 to
 * 15 for 27 points, cost and points left, the standard array, bonuses (2014: the race's, typed
 * freely; 2024: the background's, +2/+1 or +1/+1/+1, checked) and the final scores with modifiers.
 */
import { computed, ref } from "vue";

import BaseButton from "@/components/base/BaseButton.vue";
import Icon from "@/components/base/Icon.vue";
import NumberStepper from "@/components/base/NumberStepper.vue";
import SegmentedControl from "@/components/base/SegmentedControl.vue";
import { useAppI18n } from "@/core/i18n";
import { ABILITIES, type Ability } from "@/core/rules/vocabulary";
import { useRuleLabels } from "@/core/rules/ruleLabels";

import ToolPage from "../components/ToolPage.vue";
import { abilityModifierOf, POINT_BUY, pointCostOf, STANDARD_ARRAY, type ToolEdition } from "../tools/rules";

const { t } = useAppI18n();
const labels = useRuleLabels();

const startScores = () => Object.fromEntries(ABILITIES.map((ability) => [ability, POINT_BUY.minimum])) as Record<Ability, number>;
const noBonus = () => Object.fromEntries(ABILITIES.map((ability) => [ability, 0])) as Record<Ability, number>;

const edition = ref<ToolEdition>("2024");
const spread = ref<"21" | "111">("21");
const scores = ref(startScores());
const bonus = ref(noBonus());

// i18n-dynamic: guides.page.editions.*
const editions = computed(() => (["2024", "2014"] as const).map((value) => ({ value, label: t(`guides.page.editions.${value}`) })));
const spreads = computed(() => [
  { value: "21" as const, label: t("guides.tools.pointBuy.ui.spread21") },
  { value: "111" as const, label: t("guides.tools.pointBuy.ui.spread111") },
]);

const spent = computed(() => ABILITIES.reduce((sum, ability) => sum + pointCostOf(scores.value[ability]), 0));
const left = computed(() => POINT_BUY.budget - spent.value);

/** Whether the 2024 bonuses follow the chosen spread. */
const bonusFits = computed(() => {
  if (edition.value === "2014") return true;
  const given = ABILITIES.map((ability) => bonus.value[ability]).filter((value) => value > 0).sort();
  return spread.value === "21" ? given.join() === "1,2" : given.join() === "1,1,1";
});

const signed = (value: number) => (value >= 0 ? `+${value}` : `−${Math.abs(value)}`);
const total = (ability: Ability) => Math.min(20, scores.value[ability] + bonus.value[ability]);

function standardArray(): void {
  scores.value = Object.fromEntries(ABILITIES.map((ability, index) => [ability, STANDARD_ARRAY[index]])) as Record<Ability, number>;
}
function reset(): void {
  scores.value = startScores();
  bonus.value = noBonus();
}
</script>

<template>
  <ToolPage
    tool="pointBuy"
    :how="['one']"
    :questions="3"
    srd
  >
    <article class="card grid gap-5 px-5 py-5 md:px-7 md:py-6">
      <div class="flex flex-wrap items-end justify-between gap-4">
        <div
          class="points rounded-card px-4 py-2"
          :class="{ over: left < 0 }"
          aria-live="polite"
        >
          <p class="text-[0.875rem] text-ink-2">
            {{ t("guides.tools.pointBuy.ui.left") }}
          </p>
          <p class="num font-heading text-[2.25rem] leading-tight text-heading">
            {{ left }}
            <span
              v-if="left < 0"
              class="text-[0.9375rem]"
            >{{ t("guides.tools.pointBuy.ui.overspent", { count: -left }) }}</span>
          </p>
        </div>
        <div class="flex flex-wrap gap-2">
          <BaseButton
            data-track="tools.pointBuy.standardArray"
            @click="standardArray"
          >
            {{ t("guides.tools.pointBuy.ui.standardArray") }}
          </BaseButton>
          <BaseButton
            data-track="tools.pointBuy.reset"
            variant="ghost"
            icon="ui-refresh"
            @click="reset"
          >
            {{ t("guides.tools.pointBuy.ui.reset") }}
          </BaseButton>
        </div>
      </div>

      <div class="flex flex-wrap items-center gap-4">
        <SegmentedControl
          v-model="edition"
          data-track="tools.pointBuy.edition"
          :options="editions"
          :label="t('guides.page.edition')"
        />
        <SegmentedControl
          v-if="edition === '2024'"
          v-model="spread"
          data-track="tools.pointBuy.spread"
          :options="spreads"
          :label="t('guides.tools.pointBuy.ui.bonus2024')"
        />
      </div>
      <p class="text-[0.9375rem] text-ink-2">
        {{ edition === "2014" ? t("guides.tools.pointBuy.ui.bonus2014") : t("guides.tools.pointBuy.ui.bonus2024") }}
      </p>

      <div class="overflow-x-auto">
        <table class="table w-full">
          <thead>
            <tr>
              <th scope="col">
                {{ t("guides.tools.pointBuy.ui.ability") }}
              </th>
              <th scope="col">
                {{ t("guides.tools.pointBuy.ui.score") }}
              </th>
              <th scope="col">
                {{ t("guides.tools.pointBuy.ui.cost") }}
              </th>
              <th scope="col">
                {{ t("guides.tools.pointBuy.ui.bonus") }}
              </th>
              <th scope="col">
                {{ t("guides.tools.pointBuy.ui.total") }}
              </th>
              <th scope="col">
                {{ t("guides.tools.pointBuy.ui.modifier") }}
              </th>
            </tr>
          </thead>
          <tbody>
            <tr
              v-for="ability in ABILITIES"
              :key="ability"
            >
              <th
                scope="row"
                class="font-heading"
              >
                {{ labels.ability(ability) }}
              </th>
              <td>
                <NumberStepper
                  v-model="scores[ability]"
                  data-track="tools.pointBuy.score"
                  :data-track-detail="ability"
                  :label="labels.ability(ability)"
                  :min="POINT_BUY.minimum"
                  :max="POINT_BUY.maximum"
                />
              </td>
              <td class="num">
                {{ pointCostOf(scores[ability]) }}
              </td>
              <td>
                <NumberStepper
                  v-model="bonus[ability]"
                  data-track="tools.pointBuy.bonus"
                  :data-track-detail="ability"
                  :label="`${t('guides.tools.pointBuy.ui.bonus')} ${labels.ability(ability)}`"
                  :min="0"
                  :max="2"
                />
              </td>
              <td class="num font-heading text-[1.25rem] text-heading">
                {{ total(ability) }}
              </td>
              <td class="num font-heading text-[1.25rem] text-heading">
                {{ signed(abilityModifierOf(total(ability))) }}
              </td>
            </tr>
          </tbody>
        </table>
      </div>
      <p
        v-if="!bonusFits"
        class="flex items-center gap-2 text-[0.9375rem] text-ink-2"
        role="status"
      >
        <Icon
          name="ui-alert"
          :size="20"
          class="shrink-0 text-warn"
        />
        {{ spread === "21" ? t("guides.tools.pointBuy.ui.bonusInvalid21") : t("guides.tools.pointBuy.ui.bonusInvalid111") }}
      </p>
      <p class="text-[0.875rem] text-ink-3">
        {{ t("guides.tools.pointBuy.ui.standardNote") }}
      </p>
    </article>
  </ToolPage>
</template>

<style scoped>
.points {
  background-color: var(--color-parchment-sunk);
}
.points.over {
  background-color: var(--color-danger-soft);
}
</style>
