<script setup lang="ts">
/**
 * Tables of values that grow with a level (the Monk's martial arts die, a range): each with a key
 * formulas name (`scale.<key>`), the type of its values, the level it follows, and one value from
 * each level on where it changes.
 */
import { computed } from "vue";

import BaseButton from "@/components/base/BaseButton.vue";
import FormField from "@/components/base/FormField.vue";
import IconButton from "@/components/base/IconButton.vue";
import SelectInput from "@/components/base/SelectInput.vue";
import TextInput from "@/components/base/TextInput.vue";
import { useAppI18n } from "@/core/i18n";

import type { FeatureForm } from "../featureEditing";
import { blankStep, blankTrack, blankValue, keyRenamer, renameVariable, SCALE_BY, TRACK_TYPES, type TrackRow, type TrackType } from "../featureParts";
import TypedValueInput from "./TypedValueInput.vue";

const form = defineModel<FeatureForm>("form", { required: true });
const props = defineProps<{ campaignId: string; partErrors: Record<string, string> }>();

const { t } = useAppI18n();
const error = (path: string) => props.partErrors[path] ?? "";
// i18n-dynamic: features.editor.valueTypes.*, features.editor.scaleBy.*
const typeOptions = computed(() => TRACK_TYPES.map((value) => ({ value, label: t(`features.editor.valueTypes.${value}`) })));
const scaleOptions = computed(() => SCALE_BY.map((value) => ({ value, label: t(`features.editor.scaleBy.${value}`) })));

const rename = keyRenamer<TrackRow>(
  () => form.value.tracks,
  (from, to) => renameVariable(form.value, `scale.${from}`, `scale.${to}`),
);

function changeType(row: TrackRow, type: TrackType): void {
  row.valueType = type;
  for (const step of row.steps) step.value = blankValue();
}

/** A new step one level after the last. */
function addStep(row: TrackRow): void {
  const last = Number(row.steps[row.steps.length - 1]?.level);
  row.steps.push(blankStep(Number.isInteger(last) && last < 30 ? String(last + 1) : ""));
}
</script>

<template>
  <div class="flex flex-col gap-3">
    <p class="meta">
      {{ t("features.editor.scalingHint") }}
    </p>
    <p
      v-if="!form.tracks.length"
      class="text-ink-2"
    >
      {{ t("features.editor.noTracks") }}
    </p>
    <fieldset
      v-for="(row, index) in form.tracks"
      :key="index"
      class="card-sunk flex flex-col gap-4 p-4"
    >
      <legend class="sr-only">
        {{ t("features.editor.trackN", { n: index + 1 }) }}
      </legend>
      <div class="flex items-start gap-3">
        <div class="grid min-w-0 flex-1 gap-4 md:grid-cols-3">
          <FormField
            v-slot="f"
            :label="t('features.editor.key')"
            :hint="t('features.editor.trackKeyHint', { key: `scale.${row.key}` })"
            required
            :error="error(`tracks.${index}.key`)"
          >
            <TextInput
              :id="f.id"
              :model-value="row.key"
              class="font-mono"
              spellcheck="false"
              :invalid="f.invalid"
              :aria-describedby="f.describedby"
              :aria-required="f.required || undefined"
              @update:model-value="rename(row, String($event))"
            />
          </FormField>
          <FormField
            v-slot="f"
            :label="t('features.editor.valueType')"
          >
            <SelectInput
              :id="f.id"
              :model-value="row.valueType"
              :options="typeOptions"
              @update:model-value="changeType(row, $event as TrackType)"
            />
          </FormField>
          <FormField
            v-slot="f"
            :label="t('features.editor.scaleByLabel')"
          >
            <SelectInput
              :id="f.id"
              v-model="row.scaleBy"
              :options="scaleOptions"
            />
          </FormField>
        </div>
        <IconButton
          icon="aktion-loeschen"
          size="sm"
          class="mt-7"
          :label="t('features.editor.removeTrack', { n: index + 1 })"
          @click="form.tracks.splice(index, 1)"
        />
      </div>
      <fieldset class="flex flex-col gap-2">
        <legend class="text-sm font-semibold text-ink">
          {{ t("features.editor.steps") }}
        </legend>
        <p
          v-if="error(`tracks.${index}.steps`)"
          class="text-danger"
        >
          {{ error(`tracks.${index}.steps`) }}
        </p>
        <div
          v-for="(step, stepIndex) in row.steps"
          :key="stepIndex"
          class="flex items-start gap-2"
        >
          <FormField
            v-slot="f"
            :label="t('features.editor.fromLevel')"
            :error="error(`tracks.${index}.steps.${stepIndex}.level`)"
            class="w-28"
          >
            <TextInput
              :id="f.id"
              v-model="step.level"
              inputmode="numeric"
              :invalid="f.invalid"
              :aria-describedby="f.describedby"
            />
          </FormField>
          <FormField
            v-slot="f"
            :label="t('features.editor.stepValue')"
            :error="error(`tracks.${index}.steps.${stepIndex}.value`)"
            class="min-w-0 flex-1"
          >
            <TypedValueInput
              :id="f.id"
              v-model="step.value"
              :value-type="row.valueType"
              :campaign-id="campaignId"
              :invalid="f.invalid"
              :describedby="f.describedby"
            />
          </FormField>
          <IconButton
            icon="aktion-loeschen"
            size="sm"
            class="mt-7"
            :label="t('features.editor.removeStep', { n: stepIndex + 1 })"
            @click="row.steps.splice(stepIndex, 1)"
          />
        </div>
        <div>
          <BaseButton
            icon="aktion-hinzufuegen"
            size="sm"
            :disabled="row.steps.length >= 30"
            @click="addStep(row)"
          >
            {{ t("features.editor.addStep") }}
          </BaseButton>
        </div>
      </fieldset>
    </fieldset>
    <div>
      <BaseButton
        icon="aktion-hinzufuegen"
        :disabled="form.tracks.length >= 50"
        @click="form.tracks.push(blankTrack(form.tracks))"
      >
        {{ t("features.editor.addTrack") }}
      </BaseButton>
    </div>
  </div>
</template>
