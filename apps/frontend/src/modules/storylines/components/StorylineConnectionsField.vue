<script setup lang="ts">
/**
 * The ways between the storyline's scenes: from a scene (no end) to another, at some of its
 * outcomes or at every one, on a route of the storyline, with a note for the table. Only active scenes take part; a linear
 * storyline leads on one way from each scene.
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

import type { StorylineListItem } from "../api";
import { actGroupsOf } from "../model";
import { activeSections, blankConnection, type ConnectionRow, type StorylineForm } from "../storylineEditing";

const form = defineModel<StorylineForm>("form", { required: true });
const props = defineProps<{ errors: Record<string, string>; storyline: Pick<StorylineListItem, "acts" | "sections"> }>();

const { t } = useAppI18n();
const error = (path: string) => props.errors[path] ?? "";

/** Active scenes in the order of the tree (by act, start first, ends last). */
const scenes = computed(() => {
  const active = new Set(activeSections(props.storyline.sections).map((section) => section.id));
  return actGroupsOf({ acts: form.value.acts, sections: props.storyline.sections })
    .flatMap((group) => group.sections)
    .filter((section) => active.has(section.id));
});
const byId = computed(() => new Map(props.storyline.sections.map((section) => [section.id, section])));

// i18n-dynamic: storylines.kinds.*
const labelOf = (section: { name: string; kind: string }) => t("storylines.editor.sceneOption", { name: section.name, kind: t(`storylines.kinds.${section.kind}` as never) });
const fromOptions = computed(() => [
  { value: "", label: t("storylines.editor.chooseScene") },
  ...scenes.value.filter((section) => section.kind !== "END").map((section) => ({ value: section.id, label: labelOf(section) })),
]);
const toOptions = (row: ConnectionRow) => [
  { value: "", label: t("storylines.editor.chooseScene") },
  ...scenes.value.filter((section) => section.id !== row.fromSectionId).map((section) => ({ value: section.id, label: labelOf(section) })),
];
/** Routes of the form (the ones being added included), for the way's route. */
const routeOptions = computed(() => [
  { value: "", label: t("storylines.canvas.panel.noRoute") },
  ...form.value.routes.map((route, index) => ({ value: route.key, label: route.name.trim() || t("storylines.editor.route", { n: index + 1 }) })),
]);
const outcomesOf = (row: ConnectionRow) => (row.fromSectionId ? (byId.value.get(row.fromSectionId)?.outcomes ?? []) : []);

/** Choosing another start takes its outcomes away (they belong to the scene). */
function chooseFrom(row: ConnectionRow, value: string): void {
  if (row.fromSectionId === (value || null)) return;
  row.fromSectionId = value || null;
  row.outcomeKeys = [];
  if (row.toSectionId === row.fromSectionId) row.toSectionId = null;
}

function toggleOutcome(row: ConnectionRow, key: string, on: boolean): void {
  row.outcomeKeys = on ? [...row.outcomeKeys, key] : row.outcomeKeys.filter((entry) => entry !== key);
}
</script>

<template>
  <fieldset class="flex min-w-0 flex-col gap-3">
    <legend class="text-sm font-semibold text-ink">
      {{ t("storylines.editor.connections") }}
    </legend>
    <p class="meta">
      {{ t("storylines.editor.connectionsHint") }}
    </p>
    <p
      v-if="error('connections') || error('structure')"
      class="text-danger"
      role="alert"
    >
      {{ error("connections") || error("structure") }}
    </p>
    <InfoNote v-if="scenes.length < 2">
      {{ t("storylines.editor.connectionsNeedScenes") }}
    </InfoNote>
    <p
      v-else-if="!form.connections.length"
      class="text-ink-2"
    >
      {{ t("storylines.editor.noConnections") }}
    </p>
    <div
      v-for="(row, index) in form.connections"
      :key="row.key"
      class="card-sunk flex flex-col gap-3 p-3"
    >
      <div class="flex items-start gap-2">
        <div class="grid min-w-0 flex-1 gap-4 md:grid-cols-2">
          <FormField
            v-slot="f"
            :label="t('storylines.editor.from', { n: index + 1 })"
            name="connections"
            required
            :error="error(`connections.${row.key}.from`)"
          >
            <SelectInput
              :id="f.id"
              :model-value="row.fromSectionId ?? ''"
              :options="fromOptions"
              :invalid="f.invalid"
              :aria-describedby="f.describedby"
              @update:model-value="chooseFrom(row, String($event ?? ''))"
            />
          </FormField>
          <FormField
            v-slot="f"
            :label="t('storylines.editor.to')"
            name="connections"
            required
            :error="error(`connections.${row.key}.to`)"
          >
            <SelectInput
              :id="f.id"
              :model-value="row.toSectionId ?? ''"
              :options="toOptions(row)"
              :invalid="f.invalid"
              :aria-describedby="f.describedby"
              @update:model-value="row.toSectionId = String($event ?? '') || null"
            />
          </FormField>
        </div>
        <IconButton
          icon="aktion-loeschen"
          size="sm"
          class="mt-7"
          :label="t('storylines.editor.removeConnection', { n: index + 1 })"
          @click="form.connections = form.connections.filter((entry) => entry.key !== row.key)"
        />
      </div>
      <FormField
        v-if="outcomesOf(row).length"
        :label="t('storylines.editor.atOutcomes')"
        name="connections"
        :hint="t('storylines.editor.atOutcomesHint')"
        :error="error(`connections.${row.key}.outcomes`)"
      >
        <div class="flex flex-wrap gap-x-5">
          <CheckBox
            v-for="outcome in outcomesOf(row)"
            :key="outcome.key"
            :model-value="row.outcomeKeys.includes(outcome.key)"
            :label="outcome.label"
            @update:model-value="toggleOutcome(row, outcome.key, !!$event)"
          />
        </div>
      </FormField>
      <FormField
        v-if="form.routes.length || row.routeKey"
        v-slot="f"
        :label="t('storylines.canvas.panel.route')"
        name="connections"
        :error="error(`connections.${row.key}.route`)"
      >
        <SelectInput
          :id="f.id"
          :model-value="row.routeKey ?? ''"
          :options="routeOptions"
          :invalid="f.invalid"
          :aria-describedby="f.describedby"
          @update:model-value="row.routeKey = String($event ?? '') || null"
        />
      </FormField>
      <FormField
        v-slot="f"
        :label="t('storylines.editor.connectionNote')"
        name="connections"
        :error="error(`connections.${row.key}.note`)"
      >
        <TextInput
          :id="f.id"
          v-model="row.note"
          :placeholder="t('storylines.editor.connectionNotePlaceholder')"
          :invalid="f.invalid"
          :aria-describedby="f.describedby"
        />
      </FormField>
    </div>
    <BaseButton
      v-if="scenes.length >= 2"
      icon="aktion-hinzufuegen"
      size="sm"
      class="self-start"
      @click="form.connections = [...form.connections, blankConnection(form.connections)]"
    >
      {{ t("storylines.editor.addConnection") }}
    </BaseButton>
  </fieldset>
</template>
