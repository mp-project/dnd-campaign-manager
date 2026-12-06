<script setup lang="ts">
/**
 * The groups of variants of a species (lineages, ancestries …): a name, whether the character must
 * choose from it, and how many variants. A group that variants belong to can't be removed; the
 * variants themselves are managed apart.
 */
import BaseButton from "@/components/base/BaseButton.vue";
import FormField from "@/components/base/FormField.vue";
import IconButton from "@/components/base/IconButton.vue";
import TextInput from "@/components/base/TextInput.vue";
import ToggleSwitch from "@/components/base/ToggleSwitch.vue";
import InfoNote from "@/components/page/InfoNote.vue";

import { blankGroup, type SpeciesErrors, type SpeciesForm } from "../speciesEditing";
import { useSpeciesI18n } from "../i18n";

const form = defineModel<SpeciesForm>("form", { required: true });
const props = defineProps<{
  errors: SpeciesErrors;
  partErrors: Record<string, string>;
  /** Variant counts by group code, of the stored species. */
  usage: Record<string, number>;
  /** The species is stored: a group without variants is then pointed out (nothing to choose yet). */
  stored?: boolean;
}>();

const { t } = useSpeciesI18n();
const error = (path: string) => props.partErrors[path] ?? "";
</script>

<template>
  <div class="flex flex-col gap-3">
    <p class="meta">
      {{ t("species.editor.groupsHint") }}
    </p>
    <p
      v-if="errors.variantGroups && !Object.keys(partErrors).some((path) => path.startsWith('variantGroups.'))"
      class="text-danger"
      role="alert"
    >
      {{ errors.variantGroups }}
    </p>
    <p
      v-if="!form.variantGroups.length"
      class="text-ink-2"
    >
      {{ t("species.editor.noGroups") }}
    </p>
    <fieldset
      v-for="(row, index) in form.variantGroups"
      :key="row.key"
      class="card-sunk flex flex-col gap-4 p-4"
    >
      <legend class="sr-only">
        {{ t("species.editor.groupN", { n: index + 1 }) }}
      </legend>
      <div class="flex items-start gap-3">
        <FormField
          v-slot="f"
          :label="t('species.editor.groupName')"
          required
          :hint="usage[row.key] ? t('species.editor.groupUsed', usage[row.key] ?? 0, { count: usage[row.key] ?? 0 }) : undefined"
          :error="error(`variantGroups.${index}.name`)"
          class="min-w-0 flex-1"
        >
          <TextInput
            :id="f.id"
            v-model="row.name"
            :placeholder="t('species.editor.groupNamePlaceholder')"
            :invalid="f.invalid"
            :aria-describedby="f.describedby"
            :aria-required="f.required || undefined"
          />
        </FormField>
        <IconButton
          icon="aktion-loeschen"
          size="sm"
          class="mt-7"
          :disabled="!!usage[row.key]"
          :label="t('species.editor.removeGroup', { n: index + 1 })"
          @click="form.variantGroups.splice(index, 1)"
        />
      </div>
      <div class="flex flex-wrap items-start gap-x-6 gap-y-3">
        <ToggleSwitch
          v-model="row.required"
          class="mt-6"
          :label="t('species.editor.groupRequired')"
        />
        <FormField
          v-if="row.required"
          v-slot="f"
          :label="t('species.editor.groupMinimum')"
          required
          :error="error(`variantGroups.${index}.minimum`)"
          class="w-32"
        >
          <TextInput
            :id="f.id"
            v-model="row.minimum"
            inputmode="numeric"
            :invalid="f.invalid"
            :aria-describedby="f.describedby"
            :aria-required="f.required || undefined"
          />
        </FormField>
        <FormField
          v-slot="f"
          :label="t('species.editor.groupMaximum')"
          required
          :error="error(`variantGroups.${index}.maximum`)"
          class="w-32"
        >
          <TextInput
            :id="f.id"
            v-model="row.maximum"
            inputmode="numeric"
            :invalid="f.invalid"
            :aria-describedby="f.describedby"
            :aria-required="f.required || undefined"
          />
        </FormField>
      </div>
      <InfoNote
        v-if="stored && !usage[row.key]"
        tone="warn"
      >
        {{ t("species.editor.groupEmpty") }}
      </InfoNote>
    </fieldset>
    <div>
      <BaseButton
        icon="aktion-hinzufuegen"
        :disabled="form.variantGroups.length >= 10"
        @click="form.variantGroups = [...form.variantGroups, blankGroup(form.variantGroups)]"
      >
        {{ t("species.editor.addGroup") }}
      </BaseButton>
    </div>
  </div>
</template>
