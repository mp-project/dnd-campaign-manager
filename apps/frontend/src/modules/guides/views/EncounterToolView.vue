<script setup lang="ts">
/**
 * Encounter calculator (`/werkzeuge/encounter-rechner`, `/en/tools/encounter-calculator`): party
 * size and level, monsters by challenge rating and count, the difficulty under the 2014 or 2024
 * rules with the party's own thresholds as a scale, and the 2024 budget table (SRD 5.2). Starts
 * with four level 3 characters against four CR 1/4 and one CR 1/2 monster.
 */
import { computed, ref } from "vue";

import Badge from "@/components/base/Badge.vue";
import BaseButton from "@/components/base/BaseButton.vue";
import IconButton from "@/components/base/IconButton.vue";
import NumberStepper from "@/components/base/NumberStepper.vue";
import SegmentedControl from "@/components/base/SegmentedControl.vue";
import SelectInput from "@/components/base/SelectInput.vue";
import type { BadgeTone } from "@/components/base/types";
import { useAppI18n } from "@/core/i18n";
import { useFormat } from "@/core/i18n/format";
import { CHALLENGE_RATING_CODES, CHALLENGE_RATINGS, type ChallengeRatingCode } from "@/core/rules/vocabulary";

import ToolPage from "../components/ToolPage.vue";
import { BUDGETS_2024, type EncounterMonster, type EncounterRating, rateEncounter, type ToolEdition } from "../tools/rules";

const { t } = useAppI18n();
const format = useFormat();

const edition = ref<ToolEdition>("2024");
const size = ref(4);
const level = ref(3);
let nextRow = 0;
const monsters = ref<(EncounterMonster & { key: number })[]>([
  { key: nextRow++, rating: "1/4", count: 4 },
  { key: nextRow++, rating: "1/2", count: 1 },
]);

// i18n-dynamic: guides.page.editions.*
const editions = computed(() => (["2024", "2014"] as const).map((value) => ({ value, label: t(`guides.page.editions.${value}`) })));
const ratingOptions = computed(() =>
  CHALLENGE_RATING_CODES.map((code) => ({
    value: code,
    label: t("guides.tools.encounter.ui.ratingOption", { rating: code, experience: format.number(CHALLENGE_RATINGS[code].experience) }),
  })),
);

const result = computed(() => rateEncounter(edition.value, { size: size.value, level: level.value }, monsters.value));

const TONE: Record<EncounterRating, BadgeTone> = { TRIVIAL: "neutral", EASY: "green", MEDIUM: "gold", HARD: "rose", DEADLY: "danger" };
const ratingName = (rating: EncounterRating) =>
  edition.value === "2014" ? t(`guides.tools.encounter.ui.ratings2014.${rating}`) : t(`guides.tools.encounter.ui.ratings2024.${rating as Exclude<EncounterRating, "TRIVIAL">}`);

/** The scale: the method's zones between the party's thresholds and where the monsters stand. */
const scale = computed(() => {
  const { EASY, MEDIUM, HARD, DEADLY } = result.value.thresholds;
  const value = result.value.adjustedExperience;
  const last = DEADLY ?? HARD;
  const max = Math.max(Math.round(last * 1.25), Math.round(value * 1.05), 1);
  const zones: { rating: EncounterRating; from: number; to: number }[] =
    DEADLY !== null
      ? [
          { rating: "TRIVIAL", from: 0, to: EASY },
          { rating: "EASY", from: EASY, to: MEDIUM },
          { rating: "MEDIUM", from: MEDIUM, to: HARD },
          { rating: "HARD", from: HARD, to: DEADLY },
          { rating: "DEADLY", from: DEADLY, to: max },
        ]
      : [
          { rating: "EASY", from: 0, to: EASY },
          { rating: "MEDIUM", from: EASY, to: MEDIUM },
          { rating: "HARD", from: MEDIUM, to: HARD },
          { rating: "DEADLY", from: HARD, to: max },
        ];
  return { zones, max, value };
});
const percent = (value: number) => `${Math.min(100, (value / scale.value.max) * 100)}%`;
const thresholds = computed(() =>
  (["EASY", "MEDIUM", "HARD", "DEADLY"] as const).flatMap((rating) => {
    const value = result.value.thresholds[rating];
    return value === null ? [] : [{ rating, value }];
  }),
);

function addMonster(): void {
  monsters.value.push({ key: nextRow++, rating: "1", count: 1 });
}
function removeMonster(key: number): void {
  monsters.value = monsters.value.filter((monster) => monster.key !== key);
}
function setRating(monster: EncounterMonster, value: ChallengeRatingCode | "" | undefined): void {
  if (value) monster.rating = value;
}
</script>

<template>
  <ToolPage
    tool="encounter"
    :how="['2024', '2014', 'limits']"
    :questions="4"
    srd
  >
    <article class="card grid gap-6 px-5 py-5 md:grid-cols-2 md:px-7 md:py-6">
      <div class="grid content-start gap-5">
        <SegmentedControl
          v-model="edition"
          data-track="tools.encounter.edition"
          :options="editions"
          :label="t('guides.page.edition')"
        />
        <fieldset class="grid gap-3">
          <legend class="section-title">
            {{ t("guides.tools.encounter.ui.party") }}
          </legend>
          <div class="flex flex-wrap gap-4">
            <label class="grid gap-1.5">
              <span class="text-[0.9375rem] text-ink-2">{{ t("guides.tools.encounter.ui.size") }}</span>
              <NumberStepper
                v-model="size"
                data-track="tools.encounter.size"
                :label="t('guides.tools.encounter.ui.size')"
                :min="1"
                :max="12"
              />
            </label>
            <label class="grid gap-1.5">
              <span class="text-[0.9375rem] text-ink-2">{{ t("guides.tools.encounter.ui.level") }}</span>
              <NumberStepper
                v-model="level"
                data-track="tools.encounter.level"
                :label="t('guides.tools.encounter.ui.level')"
                :min="1"
                :max="20"
              />
            </label>
          </div>
        </fieldset>
        <fieldset class="grid gap-3">
          <legend class="section-title">
            {{ t("guides.tools.encounter.ui.monsters") }}
          </legend>
          <ul class="grid gap-3">
            <li
              v-for="(monster, index) in monsters"
              :key="monster.key"
              class="flex flex-wrap items-center gap-2"
            >
              <SelectInput
                :model-value="monster.rating"
                data-track="tools.encounter.rating"
                :options="ratingOptions"
                :aria-label="`${t('guides.tools.encounter.ui.rating')} ${index + 1}`"
                class="min-w-44 flex-1"
                @update:model-value="setRating(monster, $event)"
              />
              <NumberStepper
                v-model="monster.count"
                data-track="tools.encounter.count"
                :label="t('guides.tools.encounter.ui.count')"
                :min="1"
                :max="30"
              />
              <IconButton
                data-track="tools.encounter.removeMonster"
                icon="aktion-loeschen"
                :label="t('guides.tools.encounter.ui.removeMonster')"
                @click="removeMonster(monster.key)"
              />
            </li>
          </ul>
          <div>
            <BaseButton
              data-track="tools.encounter.addMonster"
              icon="aktion-hinzufuegen"
              @click="addMonster"
            >
              {{ t("guides.tools.encounter.ui.addMonster") }}
            </BaseButton>
          </div>
        </fieldset>
      </div>

      <section
        class="result grid content-start gap-4 rounded-card p-4 md:p-5"
        aria-live="polite"
        :aria-label="t('guides.tools.encounter.ui.result')"
      >
        <h2 class="section-title">
          {{ t("guides.tools.encounter.ui.result") }}
        </h2>
        <p
          v-if="!result.rating"
          class="text-ink-2"
        >
          {{ t("guides.tools.encounter.ui.noMonsters") }}
        </p>
        <template v-else>
          <Badge
            :tone="TONE[result.rating]"
            class="rating justify-self-start"
          >
            {{ ratingName(result.rating) }}
          </Badge>
          <div
            class="relative h-3 w-full overflow-hidden rounded-full bg-parchment-sunk"
            aria-hidden="true"
          >
            <span
              v-for="zone in scale.zones"
              :key="zone.rating"
              class="absolute inset-y-0"
              :class="`zone-${zone.rating}`"
              :style="{ left: percent(zone.from), width: `calc(${percent(zone.to)} - ${percent(zone.from)})` }"
            />
            <span
              class="absolute inset-y-[-2px] w-1 -translate-x-1/2 rounded-full bg-ink"
              :style="{ left: percent(scale.value) }"
            />
          </div>
          <dl class="grid grid-cols-2 gap-3">
            <div>
              <dt class="text-[0.875rem] text-ink-2">
                {{ t("guides.tools.encounter.ui.experience") }}
              </dt>
              <dd class="num font-heading text-[1.5rem] text-heading">
                {{ format.number(result.experience) }}
              </dd>
            </div>
            <div>
              <dt class="text-[0.875rem] text-ink-2">
                {{ t("guides.tools.encounter.ui.perCharacter") }}
              </dt>
              <dd class="num font-heading text-[1.5rem] text-heading">
                {{ format.number(Math.floor(result.experience / Math.max(size, 1))) }}
              </dd>
            </div>
            <div
              v-if="result.multiplier !== null"
              class="col-span-2"
            >
              <dt class="text-[0.875rem] text-ink-2">
                {{ t("guides.tools.encounter.ui.adjusted", { multiplier: format.number(result.multiplier) }) }}
              </dt>
              <dd class="num font-heading text-[1.25rem] text-heading">
                {{ format.number(result.adjustedExperience) }}
              </dd>
            </div>
          </dl>
        </template>
        <div>
          <h3 class="text-[0.875rem] font-semibold text-ink-2">
            {{ t("guides.tools.encounter.ui.thresholds") }}
          </h3>
          <dl class="mt-1 grid grid-cols-2 gap-x-4 gap-y-1 text-[0.9375rem]">
            <div
              v-for="entry in thresholds"
              :key="entry.rating"
              class="flex items-center justify-between gap-2"
              :class="{ 'font-semibold text-heading': entry.rating === result.rating }"
            >
              <dt>{{ ratingName(entry.rating) }}</dt>
              <dd class="num">
                {{ format.number(entry.value) }}
              </dd>
            </div>
          </dl>
        </div>
      </section>
    </article>

    <article class="card px-5 py-5 md:px-7 md:py-6">
      <h2 class="section-title">
        {{ t("guides.tools.encounter.ui.budgetTable") }}
      </h2>
      <div class="mt-3 overflow-x-auto">
        <table class="table num w-full">
          <thead>
            <tr>
              <th scope="col">
                {{ t("guides.tools.encounter.ui.budgetLevel") }}
              </th>
              <th scope="col">
                {{ t("guides.tools.encounter.ui.budgetLow") }}
              </th>
              <th scope="col">
                {{ t("guides.tools.encounter.ui.budgetModerate") }}
              </th>
              <th scope="col">
                {{ t("guides.tools.encounter.ui.budgetHigh") }}
              </th>
            </tr>
          </thead>
          <tbody>
            <tr
              v-for="(budget, index) in BUDGETS_2024"
              :key="index"
              :class="{ 'font-semibold': edition === '2024' && index + 1 === level }"
            >
              <th scope="row">
                {{ index + 1 }}
              </th>
              <td
                v-for="(value, column) in budget"
                :key="column"
              >
                {{ format.number(value) }}
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </article>
  </ToolPage>
</template>

<style scoped>
.result {
  background-color: var(--color-parchment-sunk);
}
.rating {
  font-size: 1.125rem;
  padding-block: 0.375rem;
  padding-inline: 0.875rem;
}
.zone-TRIVIAL { background: var(--color-neutral-soft); }
.zone-EASY { background: var(--color-ok-soft); }
.zone-MEDIUM { background: var(--color-gold-soft); }
.zone-HARD { background: var(--color-warn-soft); }
.zone-DEADLY { background: var(--color-danger-soft); }
</style>
