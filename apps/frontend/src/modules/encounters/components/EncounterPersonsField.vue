<script setup lang="ts">
/**
 * Persons of the campaign who take part, each with the side they are on. They are only listed (the
 * difficulty counts the monsters); players see those they read, without the side.
 */
import { computed } from "vue";

import BaseButton from "@/components/base/BaseButton.vue";
import FormField from "@/components/base/FormField.vue";
import IconButton from "@/components/base/IconButton.vue";
import SelectInput from "@/components/base/SelectInput.vue";
import { useAppI18n } from "@/core/i18n";
import { freeKey } from "@/core/ui/formRows";
import ContentReferenceInput from "@/modules/search/components/ContentReferenceInput.vue";

import type { EncounterForm } from "../encounterEditing";
import { ENCOUNTER_SIDES } from "../model";

const form = defineModel<EncounterForm>("form", { required: true });
const props = defineProps<{ campaignId: string; errors: Record<string, string> }>();

const { t } = useAppI18n();
const error = (path: string) => props.errors[path] ?? "";

// i18n-dynamic: encounters.sides.*
const sideOptions = computed(() => ENCOUNTER_SIDES.map((value) => ({ value, label: t(`encounters.sides.${value}`) })));

function add(): void {
  form.value.npcs = [...form.value.npcs, { key: freeKey("n", form.value.npcs), npcAssetId: null, side: "ENEMY" }];
}
</script>

<template>
  <fieldset class="flex min-w-0 flex-col gap-3">
    <legend class="sr-only">
      {{ t("encounters.editor.sections.persons") }}
    </legend>
    <p class="meta">
      {{ t("encounters.editor.personsHint") }}
    </p>
    <p
      v-if="error('npcs')"
      class="text-danger"
      role="alert"
    >
      {{ error("npcs") }}
    </p>
    <p
      v-if="!form.npcs.length"
      class="text-ink-2"
    >
      {{ t("encounters.editor.noPersons") }}
    </p>
    <div
      v-for="(row, index) in form.npcs"
      :key="row.key"
      class="card-sunk grid gap-3 p-3 md:grid-cols-[minmax(0,1fr)_12rem_auto] md:items-start"
    >
      <FormField
        :label="t('encounters.editor.person')"
        name="npcs"
        required
        :error="error(`npcs.${row.key}.npc`)"
        class="min-w-0"
      >
        <ContentReferenceInput
          :id="`encounter-npc-${row.key}`"
          v-model="row.npcAssetId"
          hide-remove
          :campaign-id="campaignId"
          :types="['NPC']"
          icon="ui-user"
          :invalid="!!error(`npcs.${row.key}.npc`)"
          :exclude="form.npcs.flatMap((other) => (other.key !== row.key && other.npcAssetId ? [other.npcAssetId] : []))"
        />
      </FormField>
      <FormField
        v-slot="f"
        :label="t('encounters.editor.side')"
        name="npcs"
      >
        <SelectInput
          :id="f.id"
          v-model="row.side"
          :options="sideOptions"
          :aria-describedby="f.describedby"
        />
      </FormField>
      <IconButton
        icon="aktion-loeschen"
        size="sm"
        class="md:mt-7"
        :label="t('encounters.editor.removePerson', { n: index + 1 })"
        @click="form.npcs = form.npcs.filter((entry) => entry.key !== row.key)"
      />
    </div>
    <BaseButton
      icon="aktion-hinzufuegen"
      size="sm"
      class="self-start"
      @click="add"
    >
      {{ t("encounters.editor.addPerson") }}
    </BaseButton>
  </fieldset>
</template>
