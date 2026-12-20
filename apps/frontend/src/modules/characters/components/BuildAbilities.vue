<script setup lang="ts">
/** How the ability scores of a build come about and which ability gets which, with the final score beside each. */
import { computed } from "vue";

import BaseButton from "@/components/base/BaseButton.vue";
import FormField from "@/components/base/FormField.vue";
import NumberStepper from "@/components/base/NumberStepper.vue";
import SegmentedControl from "@/components/base/SegmentedControl.vue";
import SelectInput from "@/components/base/SelectInput.vue";
import { useAppI18n } from "@/core/i18n";
import { useRuleLabels } from "@/core/rules/ruleLabels";
import { ABILITIES, type Ability } from "@/core/rules/vocabulary";

import { ABILITY_METHODS, modifierOf, signed } from "../build";
import type { CharacterBuilder } from "../characterBuild";

const props = defineProps<{ builder: CharacterBuilder }>();

const { t } = useAppI18n();
const rules = useRuleLabels();
const methodOptions = computed(() =>
  // i18n-dynamic: characters.abilityMethods.*
  ABILITY_METHODS.map((value) => ({ value, label: t(`characters.abilityMethods.${value}` as never) })),
);
const poolOptions = computed(() =>
  [...new Set(props.builder.pool)].sort((left, right) => right - left).map((value) => ({ value, label: String(value) })),
);
const finalScore = (ability: Ability) => props.builder.sheet?.abilities.find((row) => row.ability === ability) ?? null;
</script>

<template>
  <div class="flex flex-col gap-4">
    <SegmentedControl
      :model-value="builder.method"
      :options="methodOptions"
      :label="t('characters.wizard.abilityMethod')"
      @update:model-value="$event && builder.setMethod($event)"
    />
    <p class="text-[0.875rem] text-ink-2">
      <!-- i18n-dynamic: characters.abilityMethodHints.* -->
      {{ t(`characters.abilityMethodHints.${builder.method}` as never) }}
    </p>
    <div v-if="builder.method === 'ROLLED'">
      <BaseButton
        icon="aktion-wuerfeln"
        @click="builder.roll()"
      >
        {{ builder.pool.length ? t("characters.wizard.rollAgain") : t("characters.wizard.roll") }}
      </BaseButton>
      <p
        v-if="builder.pool.length"
        class="meta mt-2"
      >
        {{ t("characters.wizard.rolled", { values: builder.pool.join(", ") }) }}
      </p>
    </div>
    <div
      v-if="builder.method !== 'ROLLED' || builder.pool.length"
      class="grid gap-3 md:grid-cols-2"
    >
      <div
        v-for="ability in ABILITIES"
        :key="ability"
        class="card-sunk flex items-end justify-between gap-3 p-3"
      >
        <div
          v-if="builder.method === 'FREE'"
          class="flex flex-col gap-1"
        >
          <span
            aria-hidden="true"
            class="text-[0.875rem] font-semibold"
          >{{ rules.ability(ability) }}</span>
          <NumberStepper
            :label="rules.ability(ability)"
            :model-value="builder.build.abilities[ability]"
            :min="1"
            :max="30"
            @update:model-value="builder.setScore(ability, $event)"
          />
        </div>
        <FormField
          v-else
          :label="rules.ability(ability)"
        >
          <template #default="{ id }">
            <SelectInput
              :id="id"
              :model-value="builder.build.abilities[ability]"
              :options="poolOptions"
              @update:model-value="$event !== '' && builder.setScore(ability, Number($event))"
            />
          </template>
        </FormField>
        <p
          v-if="finalScore(ability)"
          class="text-right"
        >
          <span class="block font-display text-[1.375rem]">{{ finalScore(ability)!.score }}</span>
          <span class="meta">
            {{ signed(modifierOf(finalScore(ability)!.score)) }}
            <template v-if="finalScore(ability)!.increase">
              · {{ t("characters.wizard.increase", { value: signed(finalScore(ability)!.increase) }) }}
            </template>
          </span>
        </p>
      </div>
    </div>
  </div>
</template>
