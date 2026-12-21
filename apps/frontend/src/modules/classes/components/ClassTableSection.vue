<script setup lang="ts" generic="F extends SectionForm">
/**
 * The class's own columns of its table (rages, martial arts die, sneak attack …): a name, the kind
 * of value and an optional unit, then the values by level in a grid. A level without a value shows
 * nothing; features of the class may take their parameters from a column.
 */
import { computed } from "vue";

import BaseButton from "@/components/base/BaseButton.vue";
import FormField from "@/components/base/FormField.vue";
import IconButton from "@/components/base/IconButton.vue";
import SelectInput from "@/components/base/SelectInput.vue";
import TextInput from "@/components/base/TextInput.vue";
import { useAppI18n } from "@/core/i18n";
import { numberOf } from "@/core/ui/formRows";
import DistanceInput from "@/modules/campaign-settings/components/DistanceInput.vue";

import { blankTrack, TRACK_VALUE_TYPES, type TrackRow, type SectionForm } from "../classParts";

const form = defineModel<F>("form", { required: true });
const props = defineProps<{
  errors: Partial<Record<string, string>>;
  partErrors: Record<string, string>;
  /** The first level the content has (a subclass: the level it is chosen at). */
  firstLevel?: number;
}>();

const { t } = useAppI18n();
const error = (path: string) => props.partErrors[path] ?? "";
// i18n-dynamic: classes.editor.trackTypes.*
const typeOptions = TRACK_VALUE_TYPES.map((value) => ({ value, label: t(`classes.editor.trackTypes.${value}`) }));
const levels = computed(() => {
  const maximum = Math.min(20, Math.max(1, Math.trunc(numberOf(form.value.maximumLevel) ?? 20) || 20));
  return Array.from({ length: maximum }, (_, index) => index + 1).filter((level) => level >= (props.firstLevel ?? 1));
});
/** Errors in the grid, one line per column (the cell is marked). */
const gridErrors = computed(() =>
  form.value.tracks.flatMap((track, index) => {
    const level = levels.value.find((value) => error(`tracks.${index}.values.${value}`));
    return level ? [`${track.label || t("classes.editor.trackN", { n: index + 1 })}, ${t("classes.dialog.level")} ${level}: ${error(`tracks.${index}.values.${level}`)}`] : [];
  }),
);

/** Another kind of value: what was typed for the old kind no longer fits. */
function changeType(track: TrackRow, type: TrackRow["valueType"]): void {
  if (type === track.valueType) return;
  track.valueType = type;
  track.values = {};
  if (type === "DIE" || type === "DISTANCE") track.unit = "";
}

function setValue(track: TrackRow, level: number, value: string): void {
  track.values = { ...track.values, [level]: value };
}

/** A removed column leaves the features taking a value from it without one, so the row asks for another. */
function removeTrack(index: number): void {
  const key = form.value.tracks[index]?.key;
  form.value.tracks.splice(index, 1);
  for (const grant of form.value.grants) {
    for (const binding of grant.bindings) if (binding.source === "TRACK" && binding.trackKey === key) binding.trackKey = "";
  }
}
</script>

<template>
  <div class="flex flex-col gap-3">
    <p class="meta">
      {{ t("classes.editor.tableHint") }}
    </p>
    <p
      v-if="!form.tracks.length"
      class="text-ink-2"
    >
      {{ t("classes.editor.noTracks") }}
    </p>
    <fieldset
      v-for="(track, index) in form.tracks"
      :key="track.key"
      class="card-sunk flex items-start gap-3 p-4"
    >
      <legend class="sr-only">
        {{ t("classes.editor.trackN", { n: index + 1 }) }}
      </legend>
      <div class="flex min-w-0 flex-1 flex-wrap items-start gap-4">
        <FormField
          v-slot="f"
          :label="t('classes.editor.trackLabel')"
          required
          :error="error(`tracks.${index}.label`)"
          class="min-w-48 flex-1"
        >
          <TextInput
            :id="f.id"
            v-model="track.label"
            :invalid="f.invalid"
            :aria-describedby="f.describedby"
            :aria-required="f.required || undefined"
          />
        </FormField>
        <FormField
          v-slot="f"
          :label="t('classes.editor.trackType')"
          class="w-44"
        >
          <SelectInput
            :id="f.id"
            :model-value="track.valueType"
            :options="typeOptions"
            @update:model-value="changeType(track, $event as TrackRow['valueType'])"
          />
        </FormField>
        <FormField
          v-if="track.valueType !== 'DIE' && track.valueType !== 'DISTANCE'"
          v-slot="f"
          :label="t('classes.editor.trackUnit')"
          :error="error(`tracks.${index}.unit`)"
          class="w-32"
        >
          <TextInput
            :id="f.id"
            v-model="track.unit"
            :invalid="f.invalid"
            :aria-describedby="f.describedby"
          />
        </FormField>
      </div>
      <IconButton
        icon="aktion-loeschen"
        size="sm"
        class="mt-7"
        :label="t('classes.editor.removeTrack', { n: index + 1 })"
        @click="removeTrack(index)"
      />
    </fieldset>
    <div>
      <BaseButton
        icon="aktion-hinzufuegen"
        :disabled="form.tracks.length >= 50"
        @click="form.tracks = [...form.tracks, blankTrack(form.tracks)]"
      >
        {{ t("classes.editor.addTrack") }}
      </BaseButton>
    </div>

    <template v-if="form.tracks.length">
      <h3 class="eyebrow mt-3">
        {{ t("classes.editor.trackValues") }}
      </h3>
      <p class="meta">
        {{ t("classes.editor.trackValuesHint") }}
      </p>
      <p
        v-for="line in gridErrors"
        :key="line"
        class="text-danger"
      >
        {{ line }}
      </p>
      <div class="overflow-x-auto">
        <table class="table w-full">
          <thead>
            <tr>
              <th
                scope="col"
                class="w-16"
              >
                {{ t("classes.dialog.level") }}
              </th>
              <th
                v-for="(track, index) in form.tracks"
                :key="track.key"
                scope="col"
                class="min-w-28"
              >
                {{ track.label || t("classes.editor.trackN", { n: index + 1 }) }}
              </th>
            </tr>
          </thead>
          <tbody>
            <tr
              v-for="level in levels"
              :key="level"
            >
              <th
                scope="row"
                class="num"
              >
                {{ level }}
              </th>
              <td
                v-for="(track, index) in form.tracks"
                :key="track.key"
              >
                <DistanceInput
                  v-if="track.valueType === 'DISTANCE'"
                  :model-value="track.values[level] ?? ''"
                  :aria-label="`${track.label || t('classes.editor.trackN', { n: index + 1 })}, ${t('classes.dialog.level')} ${level}`"
                  :invalid="!!error(`tracks.${index}.values.${level}`)"
                  @update:model-value="setValue(track, level, $event)"
                />
                <TextInput
                  v-else
                  :model-value="track.values[level] ?? ''"
                  :inputmode="track.valueType === 'INTEGER' || track.valueType === 'BONUS' ? 'numeric' : 'text'"
                  :aria-label="`${track.label || t('classes.editor.trackN', { n: index + 1 })}, ${t('classes.dialog.level')} ${level}`"
                  :invalid="!!error(`tracks.${index}.values.${level}`)"
                  @update:model-value="setValue(track, level, String($event ?? ''))"
                />
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </template>
  </div>
</template>
