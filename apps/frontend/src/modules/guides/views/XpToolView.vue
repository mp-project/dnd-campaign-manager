<script setup lang="ts">
/**
 * XP and level calculator (`/werkzeuge/xp-rechner`, `/en/tools/xp-calculator`): a character's
 * experience → level, proficiency bonus and what the next level needs; the split of a fight's
 * experience; the whole level table 1–20 (SRD).
 */
import { computed, ref } from "vue";

import NumberStepper from "@/components/base/NumberStepper.vue";
import TextInput from "@/components/base/TextInput.vue";
import { useAppI18n } from "@/core/i18n";
import { useFormat } from "@/core/i18n/format";

import ToolPage from "../components/ToolPage.vue";
import { LEVEL_EXPERIENCE, levelOf, proficiencyBonusOf } from "../tools/rules";

const { t } = useAppI18n();
const format = useFormat();

const wholeNumber = (value: string | number | null | undefined) => Math.max(0, Math.trunc(Number(String(value ?? "").replace(/\D/g, "")) || 0));

const experience = ref<string | number | null>("2700");
const reached = computed(() => levelOf(wholeNumber(experience.value)));

const earned = ref<string | number | null>("1100");
const characters = ref(4);
const each = computed(() => Math.floor(wholeNumber(earned.value) / Math.max(characters.value, 1)));

const signed = (value: number) => `+${value}`;
</script>

<template>
  <ToolPage
    tool="xp"
    :how="['one']"
    :questions="3"
    srd
  >
    <article class="card grid gap-6 px-5 py-5 md:grid-cols-2 md:px-7 md:py-6">
      <section
        class="flex flex-col gap-4"
        aria-labelledby="xp-lookup"
      >
        <h2
          id="xp-lookup"
          class="section-title"
        >
          {{ t("guides.tools.xp.ui.lookup") }}
        </h2>
        <label class="grid gap-1.5">
          <span class="text-[0.9375rem] text-ink-2">{{ t("guides.tools.xp.ui.experience") }}</span>
          <TextInput
            v-model="experience"
            data-track="tools.xp.experience"
            inputmode="numeric"
            autocomplete="off"
          />
        </label>
        <dl
          class="result mt-auto grid grid-cols-2 gap-3 rounded-card p-4"
          aria-live="polite"
        >
          <div>
            <dt class="text-[0.875rem] text-ink-2">
              {{ t("guides.tools.xp.ui.level") }}
            </dt>
            <dd class="num font-heading text-[2rem] leading-tight text-heading">
              {{ reached.level }}
            </dd>
          </div>
          <div>
            <dt class="text-[0.875rem] text-ink-2">
              {{ t("guides.tools.xp.ui.proficiency") }}
            </dt>
            <dd class="num font-heading text-[2rem] leading-tight text-heading">
              {{ signed(proficiencyBonusOf(reached.level)) }}
            </dd>
          </div>
          <div class="col-span-2">
            <template v-if="reached.toNext !== null">
              <dt class="text-[0.875rem] text-ink-2">
                {{ t("guides.tools.xp.ui.toNext", { level: reached.level + 1 }) }}
              </dt>
              <dd class="num font-heading text-[1.25rem] text-heading">
                {{ t("guides.tools.xp.ui.amount", { amount: format.number(reached.toNext) }) }}
              </dd>
            </template>
            <dt
              v-else
              class="text-ink-2"
            >
              {{ t("guides.tools.xp.ui.maxLevel") }}
            </dt>
          </div>
        </dl>
      </section>

      <section
        class="flex flex-col gap-4"
        aria-labelledby="xp-split"
      >
        <h2
          id="xp-split"
          class="section-title"
        >
          {{ t("guides.tools.xp.ui.split") }}
        </h2>
        <label class="grid gap-1.5">
          <span class="text-[0.9375rem] text-ink-2">{{ t("guides.tools.xp.ui.earned") }}</span>
          <TextInput
            v-model="earned"
            data-track="tools.xp.earned"
            inputmode="numeric"
            autocomplete="off"
          />
        </label>
        <label class="grid justify-start gap-1.5">
          <span class="text-[0.9375rem] text-ink-2">{{ t("guides.tools.xp.ui.characters") }}</span>
          <NumberStepper
            v-model="characters"
            data-track="tools.xp.characters"
            :label="t('guides.tools.xp.ui.characters')"
            :min="1"
            :max="12"
          />
        </label>
        <div
          class="result mt-auto rounded-card p-4"
          aria-live="polite"
        >
          <p class="text-[0.875rem] text-ink-2">
            {{ t("guides.tools.xp.ui.each") }}
          </p>
          <p class="num font-heading text-[2rem] leading-tight text-heading">
            {{ format.number(each) }}
          </p>
        </div>
      </section>
    </article>

    <article class="card px-5 py-5 md:px-7 md:py-6">
      <h2 class="section-title">
        {{ t("guides.tools.xp.ui.table") }}
      </h2>
      <div class="mt-3 overflow-x-auto">
        <table class="table num w-full">
          <thead>
            <tr>
              <th scope="col">
                {{ t("guides.tools.xp.ui.tableLevel") }}
              </th>
              <th scope="col">
                {{ t("guides.tools.xp.ui.tableExperience") }}
              </th>
              <th scope="col">
                {{ t("guides.tools.xp.ui.tableProficiency") }}
              </th>
            </tr>
          </thead>
          <tbody>
            <tr
              v-for="(threshold, index) in LEVEL_EXPERIENCE"
              :key="index"
              :class="{ 'font-semibold': index + 1 === reached.level }"
            >
              <th scope="row">
                {{ index + 1 }}
              </th>
              <td>{{ format.number(threshold) }}</td>
              <td>{{ signed(proficiencyBonusOf(index + 1)) }}</td>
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
</style>
