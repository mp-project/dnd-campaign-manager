<script setup lang="ts">
/**
 * Dice roller (`/werkzeuge/wuerfel`, `/en/tools/dice-roller`): one die per click, expressions in
 * W or d notation, advantage and disadvantage on a lone d20, ability scores (4d6 without the
 * lowest, six times) and the last ten rolls. Dice come from the browser's crypto generator; they
 * tumble onto the table (`RollingDice`) before the total shows.
 */
import { computed, ref } from "vue";

import BaseButton from "@/components/base/BaseButton.vue";
import SegmentedControl from "@/components/base/SegmentedControl.vue";
import TextInput from "@/components/base/TextInput.vue";
import { useAppI18n } from "@/core/i18n";

import RollingDice, { type DiceTone, type ShownDie } from "../components/RollingDice.vue";
import ToolPage from "../components/ToolPage.vue";
import { DIE_SIDES, type DiceRoll, parseDice, rollAbilityScores, rollDice } from "../tools/dice";

type Mode = "normal" | "advantage" | "disadvantage";
type Entry = { id: number; label: string; detail: string; total: number; modifier: number; dice: ShownDie[] };

const HISTORY = 10;
/** More dice than this land at once without being shown one by one. */
const SHOWN_DICE = 20;

const { t } = useAppI18n();

const expression = ref<string | number | null>(t("guides.tools.dice.ui.example"));
const mode = ref<Mode>("normal");
const invalid = ref(false);
const history = ref<Entry[]>([]);
const abilities = ref<{ dice: ShownDie[]; score: number }[] | null>(null);
const abilitiesKey = ref(0);
const abilitiesLanded = ref<boolean[]>([]);
const settled = ref(true);
let nextId = 0;

const modes = computed(() => (["normal", "advantage", "disadvantage"] as const).map((value) => ({ value, label: t(`guides.tools.dice.ui.${value}`) })));
const latest = computed(() => history.value[0] ?? null);

const dieName = (sides: number) => t("guides.tools.dice.ui.die", { sides });

/** The dice of a roll as text: "W20: 4 | 17 → 17 · +5". */
function detailOf(roll: DiceRoll): string {
  return roll.terms
    .map((term) => {
      if (term.sides === null) return term.value >= 0 ? `+${term.value}` : `−${Math.abs(term.value)}`;
      const sign = term.sign < 0 ? "−" : "";
      const dice = `${sign}${term.rolls.length > 1 ? term.rolls.length : ""}${dieName(term.sides)}: ${term.rolls.join(roll.kept !== null && term.sides === 20 ? " | " : " + ")}`;
      return roll.kept !== null && term.sides === 20 ? `${dice} → ${t("guides.tools.dice.ui.kept", { value: roll.kept })}` : dice;
    })
    .join(" · ");
}

/** The dice to show, the d20 not kept with advantage or disadvantage marked as dropped. */
function diceOf(roll: DiceRoll): ShownDie[] {
  const dice = roll.terms.flatMap((term) => {
    if (term.sides === null) return [];
    const sides = term.sides;
    const dropIndex = roll.kept !== null && sides === 20 && term.rolls.length === 2 ? (term.rolls[0] === roll.kept ? 1 : 0) : -1;
    return term.rolls.map((value, index) => ({ sides, value, dropped: index === dropIndex }));
  });
  return dice.length > SHOWN_DICE ? [] : dice;
}

/** The four d6 of an ability score, the lowest (the first of them) dropped. */
function abilityDice(rolls: readonly number[]): ShownDie[] {
  const lowest = rolls.indexOf(Math.min(...rolls));
  return rolls.map((value, index) => ({ sides: 6, value, dropped: index === lowest }));
}

function record(label: string, roll: DiceRoll): void {
  settled.value = false;
  const modifier = roll.terms.reduce((sum, term) => (term.sides === null ? sum + term.value : sum), 0);
  history.value = [{ id: nextId++, label, detail: detailOf(roll), total: roll.total, modifier, dice: diceOf(roll) }, ...history.value].slice(0, HISTORY);
}

function rollExpression(): void {
  const text = String(expression.value ?? "");
  const terms = parseDice(text);
  invalid.value = terms === null;
  if (!terms) return;
  record(text.replace(/\s+/g, ""), rollDice(text, terms, undefined, mode.value === "normal" ? null : mode.value));
}

function rollDie(sides: number): void {
  const text = `1${dieName(sides)}`;
  const terms = parseDice(`1d${sides}`)!;
  record(text, rollDice(text, terms, undefined, sides === 20 && mode.value !== "normal" ? mode.value : null));
}

const signed = (value: number) => (value >= 0 ? `+${value}` : `−${Math.abs(value)}`);

/** A lone d20 (the kept one of advantage) showing 20 or 1. */
function toneOf(entry: Entry): DiceTone | undefined {
  const kept = entry.dice.filter((die) => !die.dropped);
  if (kept.length !== 1 || kept[0]?.sides !== 20) return undefined;
  return kept[0].value === 20 ? "critical" : kept[0].value === 1 ? "fumble" : undefined;
}

/** The sum says something the dice don't: several dice count, or a bonus is added. */
const sumTells = (entry: Entry) => entry.modifier !== 0 || entry.dice.filter((die) => !die.dropped).length > 1;

function rollAbilities(): void {
  abilities.value = rollAbilityScores().map((entry) => ({ dice: abilityDice(entry.rolls), score: entry.score }));
  abilitiesLanded.value = abilities.value.map(() => false);
  abilitiesKey.value += 1;
}

function abilityLanded(index: number): void {
  abilitiesLanded.value = abilitiesLanded.value.map((landed, position) => landed || position === index);
}
</script>

<template>
  <ToolPage
    tool="dice"
    :how="['one']"
    :questions="3"
  >
    <article class="card grid gap-6 px-5 py-5 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] md:px-7 md:py-6">
      <div class="grid content-start gap-5">
        <div
          class="flex flex-wrap gap-2"
          role="group"
          :aria-label="t('guides.tools.dice.ui.expression')"
        >
          <BaseButton
            v-for="sides in DIE_SIDES"
            :key="sides"
            data-track="tools.dice.die"
            :data-track-detail="String(sides)"
            :aria-label="t('guides.tools.dice.ui.rollDie', { sides })"
            @click="rollDie(sides)"
          >
            {{ dieName(sides) }}
          </BaseButton>
        </div>
        <SegmentedControl
          v-model="mode"
          data-track="tools.dice.mode"
          :options="modes"
          :label="t('guides.tools.dice.ui.mode')"
        />
        <form
          data-track="tools.dice.expression"
          class="grid gap-1.5"
          novalidate
          @submit.prevent="rollExpression"
        >
          <label
            for="dice-expression"
            class="text-[0.9375rem] text-ink-2"
          >{{ t("guides.tools.dice.ui.expression") }}</label>
          <div class="flex gap-2">
            <TextInput
              id="dice-expression"
              v-model="expression"
              class="flex-1"
              autocomplete="off"
              spellcheck="false"
              :placeholder="t('guides.tools.dice.ui.placeholder')"
              :invalid="invalid"
              :aria-invalid="invalid || undefined"
              aria-describedby="dice-expression-error"
            />
            <BaseButton
              data-track="tools.dice.roll"
              type="submit"
              variant="primary"
              icon="aktion-wuerfeln"
            >
              {{ t("guides.tools.dice.ui.roll") }}
            </BaseButton>
          </div>
          <p
            v-if="invalid"
            id="dice-expression-error"
            class="text-[0.875rem] text-danger"
          >
            {{ t("guides.tools.dice.ui.invalid") }}
          </p>
        </form>
        <div class="grid gap-3">
          <div>
            <BaseButton
              data-track="tools.dice.abilities"
              icon="orig-wuerfel"
              @click="rollAbilities"
            >
              {{ t("guides.tools.dice.ui.abilities") }}
            </BaseButton>
          </div>
          <div
            v-if="abilities"
            aria-live="polite"
          >
            <p class="text-[0.875rem] text-ink-2">
              {{ t("guides.tools.dice.ui.abilitiesResult") }}
            </p>
            <ul class="mt-2 grid grid-cols-3 gap-2">
              <li
                v-for="(entry, index) in abilities"
                :key="index"
                class="result rounded-card px-2 py-2 text-center"
              >
                <RollingDice
                  :dice="entry.dice"
                  :roll-key="abilitiesKey"
                  size="sm"
                  @settled="abilityLanded(index)"
                />
                <span
                  class="landing num mt-1 block font-heading text-[1.5rem] text-heading"
                  :class="{ waiting: !abilitiesLanded[index] }"
                >{{ entry.score }}</span>
              </li>
            </ul>
          </div>
        </div>
      </div>

      <section
        class="grid content-start gap-4"
        :aria-label="t('guides.tools.dice.ui.history')"
      >
        <div
          class="result rounded-card p-4 text-center"
          aria-live="polite"
        >
          <template v-if="latest">
            <p class="text-[0.875rem] text-ink-2">
              {{ latest.label }}
            </p>
            <RollingDice
              v-if="latest.dice.length"
              :dice="latest.dice"
              :roll-key="latest.id"
              :tone="toneOf(latest)"
              class="my-4"
              @settled="settled = true"
            />
            <p
              v-if="latest.dice.length"
              class="sr-only"
            >
              {{ t("guides.tools.dice.ui.sum", { total: latest.total }) }} · {{ latest.detail }}
            </p>
            <p
              v-if="latest.dice.length && sumTells(latest)"
              class="landing num font-heading text-[1.5rem] text-heading"
              :class="{ waiting: !settled }"
              aria-hidden="true"
            >
              {{ t("guides.tools.dice.ui.sum", { total: latest.total }) }}
              <span
                v-if="latest.modifier !== 0"
                class="text-[1rem] text-ink-2"
              >{{ t("guides.tools.dice.ui.withModifier", { modifier: signed(latest.modifier) }) }}</span>
            </p>
            <p
              v-if="toneOf(latest)"
              class="landing font-semibold"
              :class="[{ waiting: !settled }, toneOf(latest) === 'critical' ? 'text-brand' : 'text-danger']"
            >
              {{ toneOf(latest) === "critical" ? t("guides.tools.dice.ui.natural20") : t("guides.tools.dice.ui.natural1") }}
            </p>
            <template v-if="!latest.dice.length">
              <p class="num font-display text-[3.5rem] leading-none font-bold text-heading">
                {{ latest.total }}
              </p>
              <p class="num mt-2 text-[0.875rem] text-ink-2">
                {{ latest.detail }}
              </p>
            </template>
          </template>
          <p
            v-else
            class="py-6 text-ink-2"
          >
            {{ t("guides.tools.dice.ui.empty") }}
          </p>
        </div>
        <div v-if="history.length > 1">
          <h2
            id="dice-history"
            class="text-[0.875rem] font-semibold text-ink-2"
          >
            {{ t("guides.tools.dice.ui.history") }}
          </h2>
          <ol
            class="history mt-1 divide-y divide-line overflow-y-auto overscroll-contain pr-2"
            tabindex="0"
            aria-labelledby="dice-history"
          >
            <li
              v-for="entry in history.slice(1)"
              :key="entry.id"
              class="flex items-baseline justify-between gap-3 py-1.5 text-[0.9375rem]"
            >
              <span class="min-w-0">
                <span class="font-semibold">{{ entry.label }}</span>
                <span class="num ml-2 text-[0.8125rem] text-ink-3">{{ entry.detail }}</span>
              </span>
              <span class="num font-heading text-[1.125rem] text-heading">{{ entry.total }}</span>
            </li>
          </ol>
        </div>
      </section>
    </article>
  </ToolPage>
</template>

<style scoped>
.result {
  background-color: var(--color-parchment-sunk);
}
/* About five rolls high; older ones scroll inside instead of lengthening the page. */
.history {
  max-height: 13rem;
}
/* The total and the scores appear once the dice lie still. */
.landing {
  transition:
    opacity var(--motion-duration-base) var(--motion-ease-standard),
    transform var(--motion-duration-base) var(--motion-ease-spring);
}
.landing.waiting {
  opacity: 0;
  transform: scale(0.85);
}
:root[data-reduced-motion] .landing {
  transition: none;
}
</style>
