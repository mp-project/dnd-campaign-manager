<script setup lang="ts">
/**
 * The place's own ways to other places of the campaign: where to, what kind of way, how long (hours
 * and minutes), how one travels, how dangerous, whether it leads back as well, and a note for the
 * game master. Ways other places have to this one are listed below; they are changed there.
 */
import { computed } from "vue";

import BaseButton from "@/components/base/BaseButton.vue";
import CheckBox from "@/components/base/CheckBox.vue";
import FormField from "@/components/base/FormField.vue";
import IconButton from "@/components/base/IconButton.vue";
import SelectInput from "@/components/base/SelectInput.vue";
import TextInput from "@/components/base/TextInput.vue";
import InfoNote from "@/components/page/InfoNote.vue";
import { useAppI18n } from "@/core/i18n";

import type { LocationListItem, LocationWay } from "../api";
import { useLocationFormat } from "../format";
import { freeWayKey, type LocationErrors, type LocationForm, WAYS_MAX } from "../locationEditing";
import { DANGERS, toTree, TRAVEL_MODES, WAY_KINDS } from "../model";

const form = defineModel<LocationForm>("form", { required: true });
const props = defineProps<{
  errors: LocationErrors;
  /** Every active place of the campaign, for the other end. */
  places: readonly LocationListItem[];
  /** The place being edited; null for a new one. */
  placeId: string | null;
  /** Ways of other places to this one (`IN`), shown for reference. */
  incoming: readonly LocationWay[];
}>();

const { t } = useAppI18n();
const format = useLocationFormat();

// i18n-dynamic: locations.types.*, locations.wayKinds.*, locations.travelModes.*, locations.dangers.*
/** Places already joined to this one by a way of theirs that leads back as well. */
const joined = computed(() => new Set(props.incoming.filter((way) => way.bidirectional).map((way) => way.place.id)));
const targetOptions = computed(() =>
  toTree(props.places)
    .filter((place) => place.id !== props.placeId && (!joined.value.has(place.id) || form.value.ways.some((row) => row.targetId === place.id)))
    .map((place) => ({ value: place.id, label: `${" ".repeat(place.depth)}${place.name} (${t(`locations.types.${place.type}`)})` })),
);
const kindOptions = computed(() => WAY_KINDS.map((value) => ({ value, label: t(`locations.wayKinds.${value}`) })));
const modeOptions = computed(() => [{ value: "" as const, label: t("locations.editor.ways.unknown") }, ...TRAVEL_MODES.map((value) => ({ value, label: t(`locations.travelModes.${value}`) }))]);
const dangerOptions = computed(() => [{ value: "" as const, label: t("locations.editor.ways.unknown") }, ...DANGERS.map((value) => ({ value, label: t(`locations.dangers.${value}`) }))]);
const nameOf = (id: string) => props.places.find((place) => place.id === id)?.name ?? t("locations.editor.ways.unnamed");

/** One way of another place to this one, as a line. */
const incomingText = (way: LocationWay) =>
  [t("locations.editor.ways.incomingRow", { name: way.place.name, kind: t(`locations.wayKinds.${way.kind}`) }), format.wayFacts(way)]
    .filter(Boolean)
    .join(" · ");

function add(): void {
  form.value.ways = [
    ...form.value.ways,
    { key: freeWayKey(form.value.ways), targetId: "", kind: "PATH", hours: "", minutes: "", travelMode: "", danger: "", bidirectional: true, note: "" },
  ];
}

function remove(index: number): void {
  form.value.ways = form.value.ways.filter((_, other) => other !== index);
}
</script>

<template>
  <div class="flex flex-col gap-4">
    <InfoNote
      v-if="errors.ways"
      tone="danger"
      announce
    >
      {{ errors.ways }}
    </InfoNote>
    <p
      v-if="form.ways.length === 0"
      class="meta"
    >
      {{ t("locations.editor.ways.none") }}
    </p>
    <fieldset
      v-for="(row, index) in form.ways"
      :key="row.key"
      class="card-sunk grid gap-3 p-3"
    >
      <legend class="sr-only">
        {{ t("locations.editor.ways.legend", { name: row.targetId ? nameOf(row.targetId) : String(index + 1) }) }}
      </legend>
      <div class="flex items-start gap-2">
        <div class="grid flex-1 gap-3 md:grid-cols-2">
          <FormField
            v-slot="f"
            :label="t('locations.editor.ways.target')"
            required
          >
            <SelectInput
              :id="f.id"
              v-model="row.targetId"
              :options="targetOptions"
              :placeholder="t('locations.editor.ways.targetPlaceholder')"
              :aria-describedby="f.describedby"
              :aria-required="true"
            />
          </FormField>
          <FormField
            v-slot="f"
            :label="t('locations.editor.ways.kind')"
          >
            <SelectInput
              :id="f.id"
              v-model="row.kind"
              :options="kindOptions"
            />
          </FormField>
        </div>
        <IconButton
          icon="aktion-loeschen"
          :label="t('locations.editor.ways.remove')"
          class="mt-7"
          @click="remove(index)"
        />
      </div>
      <div class="grid gap-3 md:grid-cols-4">
        <FormField
          v-slot="f"
          :label="t('locations.editor.ways.hours')"
        >
          <TextInput
            :id="f.id"
            v-model="row.hours"
            inputmode="numeric"
          />
        </FormField>
        <FormField
          v-slot="f"
          :label="t('locations.editor.ways.minutes')"
        >
          <TextInput
            :id="f.id"
            v-model="row.minutes"
            inputmode="numeric"
          />
        </FormField>
        <FormField
          v-slot="f"
          :label="t('locations.editor.ways.mode')"
        >
          <SelectInput
            :id="f.id"
            v-model="row.travelMode"
            :options="modeOptions"
          />
        </FormField>
        <FormField
          v-slot="f"
          :label="t('locations.editor.ways.danger')"
        >
          <SelectInput
            :id="f.id"
            v-model="row.danger"
            :options="dangerOptions"
          />
        </FormField>
      </div>
      <FormField
        v-slot="f"
        :label="t('locations.editor.ways.note')"
        :hint="t('locations.editor.ways.noteHint')"
      >
        <TextInput
          :id="f.id"
          v-model="row.note"
          :aria-describedby="f.describedby"
        />
      </FormField>
      <CheckBox
        v-model="row.bidirectional"
        :label="t('locations.editor.ways.bidirectional')"
      />
    </fieldset>
    <div>
      <BaseButton
        icon="aktion-hinzufuegen"
        :disabled="form.ways.length >= WAYS_MAX || targetOptions.length === 0"
        @click="add"
      >
        {{ t("locations.editor.ways.add") }}
      </BaseButton>
    </div>

    <section
      v-if="incoming.length"
      class="grid gap-2"
    >
      <h3 class="label">
        {{ t("locations.editor.ways.incoming") }}
      </h3>
      <ul class="grid gap-1">
        <li
          v-for="way in incoming"
          :key="`${way.place.id}-${way.key}`"
          class="meta"
        >
          {{ incomingText(way) }}
        </li>
      </ul>
    </section>
  </div>
</template>
