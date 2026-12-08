<script setup lang="ts">
/**
 * Values that grow with the character level (the dice of a cantrip) or with the slot level the
 * spell is cast with: per track a name effects refer to, what it grows with, the kind of value and
 * the steps (from which level which value applies).
 */
import { computed } from "vue";

import BaseButton from "@/components/base/BaseButton.vue";
import FormField from "@/components/base/FormField.vue";
import IconButton from "@/components/base/IconButton.vue";
import SelectInput from "@/components/base/SelectInput.vue";
import TextInput from "@/components/base/TextInput.vue";
import { useAppI18n } from "@/core/i18n";
import { useRuleLabels } from "@/core/rules/ruleLabels";
import { DIE_FACES } from "@/core/rules/vocabulary";

import type { SpellErrors, SpellForm } from "../spellEditing";
import { blankStep, blankTrack, DISTANCE_UNITS, numberOf, SCALE_BY, SCALING_VALUE_TYPES, type TrackRow } from "../spellParts";

const form = defineModel<SpellForm>("form", { required: true });
const props = defineProps<{
  errors: SpellErrors;
  /** Errors at the rows' fields, by path (`scalingTracks.0.steps.1.count`). */
  partErrors: Record<string, string>;
}>();

const { t } = useAppI18n();
const rules = useRuleLabels();
// i18n-dynamic: spells.editor.scaleBy.*, spells.editor.valueTypes.*, spells.editor.distanceUnits.*
const options = <V extends string>(values: readonly V[], prefix: string) =>
  values.map((value) => ({ value, label: t(`${prefix}.${value}` as never) }));
const level = computed(() => Number(form.value.level) || 0);
const scaleOptions = computed(() => options(level.value === 0 ? (["CHARACTER_LEVEL"] as const) : SCALE_BY, "spells.editor.scaleBy"));
const dieOptions = DIE_FACES.map((faces) => ({ value: String(faces), label: rules.dice("", faces) }));
const error = (path: string) => props.partErrors[path] ?? "";

/** The next step starts one level above the last. */
function addStep(track: TrackRow): void {
  const last = numberOf(track.steps.at(-1)?.minimumLevel ?? "");
  track.steps.push(blankStep(last === null || Number.isNaN(last) ? "" : String(last + 1)));
}
</script>

<template>
  <div class="flex flex-col gap-3">
    <p class="meta">
      {{ level === 0 ? t("spells.editor.scalingHintCantrip") : t("spells.editor.scalingHint") }}
    </p>
    <p
      v-if="!form.scalingTracks.length"
      class="text-ink-2"
    >
      {{ t("spells.editor.noTracks") }}
    </p>
    <fieldset
      v-for="(track, index) in form.scalingTracks"
      :key="index"
      class="card-sunk flex flex-col gap-4 p-4"
    >
      <legend class="sr-only">
        {{ t("spells.editor.trackN", { n: index + 1 }) }}
      </legend>
      <div class="flex items-start gap-3">
        <div class="grid min-w-0 flex-1 gap-4 md:grid-cols-3">
          <FormField
            v-slot="f"
            :label="t('spells.editor.trackKey')"
            :hint="t('spells.editor.trackKeyHint')"
            required
            :error="error(`scalingTracks.${index}.key`)"
          >
            <TextInput
              :id="f.id"
              v-model="track.key"
              :invalid="f.invalid"
              :aria-describedby="f.describedby"
            />
          </FormField>
          <FormField
            v-slot="f"
            :label="t('spells.editor.trackScaleBy')"
            :error="error(`scalingTracks.${index}.scaleBy`)"
          >
            <SelectInput
              :id="f.id"
              v-model="track.scaleBy"
              :options="scaleOptions"
              :invalid="f.invalid"
              :aria-describedby="f.describedby"
            />
          </FormField>
          <FormField
            v-slot="f"
            :label="t('spells.editor.valueType')"
          >
            <SelectInput
              :id="f.id"
              v-model="track.valueType"
              :options="options(SCALING_VALUE_TYPES, 'spells.editor.valueTypes')"
            />
          </FormField>
        </div>
        <IconButton
          icon="aktion-loeschen"
          size="sm"
          class="mt-7"
          :label="t('spells.editor.removeTrack', { n: index + 1 })"
          @click="form.scalingTracks.splice(index, 1)"
        />
      </div>
      <p
        v-if="error(`scalingTracks.${index}.steps`)"
        class="text-danger"
      >
        {{ error(`scalingTracks.${index}.steps`) }}
      </p>
      <div
        v-for="(step, stepIndex) in track.steps"
        :key="stepIndex"
        class="grid items-start gap-3 md:grid-cols-[minmax(0,1fr)_minmax(0,2fr)_auto]"
      >
        <FormField
          v-slot="f"
          :label="track.scaleBy === 'SLOT_LEVEL' ? t('spells.editor.fromSlotLevel') : t('spells.editor.fromCharacterLevel')"
          :error="error(`scalingTracks.${index}.steps.${stepIndex}.minimumLevel`)"
        >
          <TextInput
            :id="f.id"
            v-model="step.minimumLevel"
            inputmode="numeric"
            :invalid="f.invalid"
            :aria-describedby="f.describedby"
          />
        </FormField>
        <div
          v-if="track.valueType === 'DIE'"
          class="grid grid-cols-2 gap-3"
        >
          <FormField
            v-slot="f"
            :label="t('spells.editor.diceCount')"
            :error="error(`scalingTracks.${index}.steps.${stepIndex}.count`)"
          >
            <TextInput
              :id="f.id"
              v-model="step.count"
              inputmode="numeric"
              :invalid="f.invalid"
              :aria-describedby="f.describedby"
            />
          </FormField>
          <FormField
            v-slot="f"
            :label="t('spells.editor.diceFaces')"
            :error="error(`scalingTracks.${index}.steps.${stepIndex}.faces`)"
          >
            <SelectInput
              :id="f.id"
              v-model="step.faces"
              :options="dieOptions"
              :invalid="f.invalid"
              :aria-describedby="f.describedby"
            />
          </FormField>
        </div>
        <div
          v-else-if="track.valueType === 'DISTANCE'"
          class="grid grid-cols-2 gap-3"
        >
          <FormField
            v-slot="f"
            :label="t('spells.editor.stepValue')"
            :error="error(`scalingTracks.${index}.steps.${stepIndex}.distance`)"
          >
            <TextInput
              :id="f.id"
              v-model="step.distance"
              inputmode="decimal"
              :invalid="f.invalid"
              :aria-describedby="f.describedby"
            />
          </FormField>
          <FormField
            v-slot="f"
            :label="t('spells.editor.unit')"
          >
            <SelectInput
              :id="f.id"
              v-model="step.unit"
              :options="options(DISTANCE_UNITS, 'spells.editor.distanceUnits')"
            />
          </FormField>
        </div>
        <FormField
          v-else
          v-slot="f"
          :label="t('spells.editor.stepValue')"
          :error="error(`scalingTracks.${index}.steps.${stepIndex}.${track.valueType === 'TEXT' ? 'text' : 'number'}`)"
        >
          <TextInput
            v-if="track.valueType === 'TEXT'"
            :id="f.id"
            v-model="step.text"
            :invalid="f.invalid"
            :aria-describedby="f.describedby"
          />
          <TextInput
            v-else
            :id="f.id"
            v-model="step.number"
            :inputmode="track.valueType === 'DECIMAL' ? 'decimal' : 'numeric'"
            :invalid="f.invalid"
            :aria-describedby="f.describedby"
          />
        </FormField>
        <IconButton
          icon="aktion-loeschen"
          size="sm"
          class="md:mt-7"
          :label="t('spells.editor.removeStep', { n: stepIndex + 1 })"
          @click="track.steps.splice(stepIndex, 1)"
        />
      </div>
      <div>
        <BaseButton
          icon="aktion-hinzufuegen"
          size="sm"
          :disabled="track.steps.length >= 20"
          @click="addStep(track)"
        >
          {{ t("spells.editor.addStep") }}
        </BaseButton>
      </div>
    </fieldset>
    <div>
      <BaseButton
        icon="aktion-hinzufuegen"
        :disabled="form.scalingTracks.length >= 50"
        @click="form.scalingTracks.push(blankTrack(form.scalingTracks, level))"
      >
        {{ t("spells.editor.addTrack") }}
      </BaseButton>
    </div>
  </div>
</template>
