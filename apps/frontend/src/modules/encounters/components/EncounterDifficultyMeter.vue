<script setup lang="ts">
/**
 * How hard the encounter is for the group (full view): the difficulty (the game master's choice
 * marked as such, with the computed one beside it), the group it was computed for (the campaign's,
 * with a way to its setting, or the encounter's own), the monsters' experience against the group's
 * thresholds as a scale, and the thresholds in numbers. The scale only repeats what the words say.
 */
import { computed, useId } from "vue";
import { useRoute } from "vue-router";

import Badge from "@/components/base/Badge.vue";
import { useAppI18n } from "@/core/i18n";
import { useFormat } from "@/core/i18n/format";
import { useCan } from "@/core/permissions/useCan";

import type { EncounterDifficulty } from "../api";
import { useEncounterFormat } from "../format";
import { difficultyScale, ENCOUNTER_RATING_TONE } from "../model";

const props = defineProps<{ difficulty: EncounterDifficulty; overridden: boolean }>();

const { t } = useAppI18n();
const format = useFormat();
const route = useRoute();
const { can } = useCan();
const headingId = useId();
const encounterFormat = useEncounterFormat();

const scale = computed(() => difficultyScale(props.difficulty));
const percent = (value: number) => `${Math.min(100, (value / scale.value.max) * 100)}%`;
/** The thresholds named in the numbers below the scale (2024 has no deadly one). */
const thresholds = computed(() =>
  (["EASY", "MEDIUM", "HARD", "DEADLY"] as const).flatMap((rating) => {
    const value = props.difficulty.thresholds[rating];
    return value === null ? [] : [{ rating, value }];
  }),
);
/** The group's setting, for those who may change it, while the encounter has no group of its own. */
const partyTo = computed(() =>
  props.difficulty.party.source === "CAMPAIGN" && can("campaignSettings.update") && route.meta.area === "campaign"
    ? { name: "campaign-settings-party", params: { campaign: route.params.campaign } }
    : null,
);
</script>

<template>
  <section
    class="grid gap-2"
    :aria-labelledby="headingId"
  >
    <h3
      :id="headingId"
      class="difficulty-heading"
    >
      {{ t("encounters.dialog.difficulty") }}
    </h3>
    <div class="flex flex-wrap items-center gap-2">
      <Badge
        v-if="difficulty.difficulty"
        :tone="ENCOUNTER_RATING_TONE[difficulty.difficulty]"
      >
        {{ encounterFormat.difficulty(difficulty.method, difficulty.difficulty) }}
      </Badge>
      <span
        v-else
        class="text-ink-2"
      >{{ t("encounters.dialog.noOpponents") }}</span>
      <span
        v-if="overridden"
        class="meta"
      >
        {{
          difficulty.rating
            ? t("encounters.dialog.overridden", { rating: encounterFormat.difficulty(difficulty.method, difficulty.rating) })
            : t("encounters.dialog.overriddenNoRating")
        }}
      </span>
    </div>
    <p class="text-[0.875rem] text-ink-2">
      {{ t(difficulty.party.source === "CAMPAIGN" ? "encounters.dialog.partyCampaign" : "encounters.dialog.partyOwn", { party: encounterFormat.party(difficulty.party) }) }}
      <RouterLink
        v-if="partyTo"
        :to="partyTo"
        class="underline hover:text-ink"
      >
        {{ t("encounters.dialog.partyChange") }}
      </RouterLink>
    </p>
    <template v-if="difficulty.monsterCount > 0">
      <div
        class="relative mt-1 h-2.5 w-full overflow-hidden rounded-full bg-parchment-sunk"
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
      <p class="num text-[0.875rem]">
        {{
          difficulty.multiplier !== null
            ? t("encounters.dialog.experienceAdjusted", difficulty.monsterCount, {
              experience: format.number(difficulty.experience),
              multiplier: format.number(difficulty.multiplier),
              adjusted: format.number(difficulty.adjustedExperience),
              count: difficulty.monsterCount,
            })
            : t("encounters.dialog.experience", difficulty.monsterCount, { experience: format.number(difficulty.experience), count: difficulty.monsterCount })
        }}
      </p>
    </template>
    <dl class="flex flex-wrap gap-x-4 gap-y-1 text-[0.875rem]">
      <div
        v-for="entry in thresholds"
        :key="entry.rating"
        class="flex items-center gap-1.5"
      >
        <dt class="text-ink-2">
          {{ encounterFormat.difficulty(difficulty.method, entry.rating) }}
        </dt>
        <dd class="num">
          {{ t(difficulty.method === "DMG_2014" ? "encounters.dialog.from" : "encounters.dialog.upTo", { amount: format.number(entry.value) }) }}
        </dd>
      </div>
    </dl>
  </section>
</template>

<style scoped>
.difficulty-heading {
  border-bottom: 1px solid var(--color-gold-soft);
  padding-bottom: 0.25rem;
  font-family: var(--font-heading);
  font-size: 1.0625rem;
  font-weight: 700;
  color: var(--color-brand);
}
.zone-TRIVIAL { background: var(--color-neutral-soft); }
.zone-EASY { background: var(--color-ok-soft); }
.zone-MEDIUM { background: var(--color-gold-soft); }
.zone-HARD { background: var(--color-warn-soft); }
.zone-DEADLY { background: var(--color-danger-soft); }
</style>
