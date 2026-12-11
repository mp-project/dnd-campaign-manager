<script setup lang="ts">
/**
 * The proficiencies a background grants: skills, tools or languages, each grant either fixed (all
 * its options) or a choice of some of them. A choice without options offers any of the kind. Skills
 * and languages are named by their code, tools by the tool item (a stored tool code stays as it is).
 */
import { computed } from "vue";

import BaseButton from "@/components/base/BaseButton.vue";
import FormField from "@/components/base/FormField.vue";
import IconButton from "@/components/base/IconButton.vue";
import SegmentedControl from "@/components/base/SegmentedControl.vue";
import SelectInput from "@/components/base/SelectInput.vue";
import TextInput from "@/components/base/TextInput.vue";
import { useAppI18n } from "@/core/i18n";
import { useRuleLabels } from "@/core/rules/ruleLabels";
import { LANGUAGES, SKILLS } from "@/core/rules/vocabulary";
import ContentReferenceInput from "@/modules/search/components/ContentReferenceInput.vue";

import type { BackgroundErrors, BackgroundForm } from "../backgroundEditing";
import { blankProficiency, PROFICIENCY_TYPES, type ProficiencyRow, SELECTION_MODES } from "../backgroundParts";

const form = defineModel<BackgroundForm>("form", { required: true });
const props = defineProps<{
  campaignId: string;
  errors: BackgroundErrors;
  partErrors: Record<string, string>;
}>();

const { t } = useAppI18n();
const labels = useRuleLabels();
const error = (path: string) => props.partErrors[path] ?? "";
// i18n-dynamic: backgrounds.proficiencyTypes.*, backgrounds.editor.selectionModes.*
const typeOptions = PROFICIENCY_TYPES.map((value) => ({ value, label: t(`backgrounds.proficiencyTypes.${value}`) }));
const modeOptions = SELECTION_MODES.map((value) => ({ value, label: t(`backgrounds.editor.selectionModes.${value}`) }));
const grantKeys = computed(() => [...form.value.proficiencyGrants, ...form.value.featGrants, ...form.value.featureGrants]);

/** The codes a kind offers; tools are items. A stored unknown code stays offered. */
function codesOf(row: ProficiencyRow, own: string | null): { value: string; label: string }[] {
  const codes: readonly string[] = row.type === "SKILL" ? SKILLS : row.type === "LANGUAGE" ? LANGUAGES : [];
  const label = row.type === "SKILL" ? labels.skill : labels.language;
  return [...new Set([...codes, ...(own ? [own] : [])])]
    .filter((code) => code === own || !row.options.some((option) => option.code === code))
    .map((code) => ({ value: code, label: label(code) }));
}

/** Another kind means other options: they start over. */
function changeType(row: ProficiencyRow, type: ProficiencyRow["type"]): void {
  if (type === row.type) return;
  row.type = type;
  row.options = [];
}

function addOption(row: ProficiencyRow): void {
  if (row.type === "TOOL") {
    row.options.push({ code: null, assetId: null });
    return;
  }
  const free = codesOf(row, null)[0];
  if (free) row.options.push({ code: free.value, assetId: null });
}
</script>

<template>
  <div class="flex flex-col gap-3">
    <p class="meta">
      {{ t("backgrounds.editor.proficienciesHint") }}
    </p>
    <p
      v-if="errors.proficiencyGrants && !Object.keys(partErrors).some((path) => path.startsWith('proficiencyGrants.'))"
      class="text-danger"
    >
      {{ errors.proficiencyGrants }}
    </p>
    <p
      v-if="!form.proficiencyGrants.length"
      class="text-ink-2"
    >
      {{ t("backgrounds.editor.noProficiencies") }}
    </p>
    <fieldset
      v-for="(row, index) in form.proficiencyGrants"
      :key="row.key"
      class="card-sunk flex flex-col gap-4 p-4"
    >
      <legend class="sr-only">
        {{ t("backgrounds.editor.proficiencyN", { n: index + 1 }) }}
      </legend>
      <p
        v-if="error(`proficiencyGrants.${index}`)"
        class="text-danger"
      >
        {{ error(`proficiencyGrants.${index}`) }}
      </p>
      <div class="flex items-start gap-3">
        <div class="flex min-w-0 flex-1 flex-wrap items-start gap-4">
          <FormField
            v-slot="f"
            :label="t('backgrounds.editor.proficiencyType')"
            class="min-w-40 flex-1"
          >
            <SelectInput
              :id="f.id"
              :model-value="row.type"
              :options="typeOptions"
              @update:model-value="changeType(row, $event as ProficiencyRow['type'])"
            />
          </FormField>
          <FormField :label="t('backgrounds.editor.selectionMode')">
            <SegmentedControl
              v-model="row.selectionMode"
              :options="modeOptions"
              :label="t('backgrounds.editor.selectionMode')"
            />
          </FormField>
          <FormField
            v-if="row.selectionMode === 'CHOOSE'"
            v-slot="f"
            :label="t('backgrounds.editor.choiceCount')"
            :error="error(`proficiencyGrants.${index}.choiceCount`)"
            class="w-24"
          >
            <TextInput
              :id="f.id"
              v-model="row.choiceCount"
              inputmode="numeric"
              :invalid="f.invalid"
              :aria-describedby="f.describedby"
            />
          </FormField>
        </div>
        <IconButton
          icon="aktion-loeschen"
          size="sm"
          class="mt-7"
          :label="t('backgrounds.editor.removeProficiency', { n: index + 1 })"
          @click="form.proficiencyGrants.splice(index, 1)"
        />
      </div>
      <fieldset class="flex flex-col gap-2">
        <legend class="text-sm font-semibold text-ink">
          {{ t("backgrounds.editor.options") }}
        </legend>
        <p class="meta">
          {{ row.selectionMode === "CHOOSE" ? t("backgrounds.editor.optionsChooseHint") : t("backgrounds.editor.optionsFixedHint") }}
        </p>
        <p
          v-if="error(`proficiencyGrants.${index}.options`)"
          class="text-danger"
        >
          {{ error(`proficiencyGrants.${index}.options`) }}
        </p>
        <div
          v-for="(option, optionIndex) in row.options"
          :key="optionIndex"
          class="flex items-start gap-2"
        >
          <FormField
            v-slot="f"
            :label="t('backgrounds.editor.optionN', { n: optionIndex + 1 })"
            :error="error(`proficiencyGrants.${index}.options.${optionIndex}`)"
            class="min-w-0 flex-1"
          >
            <ContentReferenceInput
              v-if="row.type === 'TOOL' && !option.code"
              :id="f.id"
              v-model="option.assetId"
              hide-remove
              :campaign-id="campaignId"
              :types="['ITEM']"
              icon="nav-gegenstaende"
              :invalid="f.invalid"
            />
            <TextInput
              v-else-if="row.type === 'TOOL'"
              :id="f.id"
              :model-value="option.code ?? ''"
              readonly
              :aria-describedby="f.describedby"
            />
            <SelectInput
              v-else
              :id="f.id"
              :model-value="option.code ?? ''"
              :options="codesOf(row, option.code)"
              :invalid="f.invalid"
              :aria-describedby="f.describedby"
              @update:model-value="option.code = String($event)"
            />
          </FormField>
          <IconButton
            icon="aktion-loeschen"
            size="sm"
            class="mt-7"
            :label="t('backgrounds.editor.removeOption', { n: optionIndex + 1 })"
            @click="row.options.splice(optionIndex, 1)"
          />
        </div>
        <div>
          <BaseButton
            icon="aktion-hinzufuegen"
            size="sm"
            :disabled="row.options.length >= 50 || (row.type !== 'TOOL' && !codesOf(row, null).length)"
            @click="addOption(row)"
          >
            {{ t("backgrounds.editor.addOption") }}
          </BaseButton>
        </div>
      </fieldset>
    </fieldset>
    <div>
      <BaseButton
        icon="aktion-hinzufuegen"
        :disabled="form.proficiencyGrants.length >= 30"
        @click="form.proficiencyGrants = [...form.proficiencyGrants, blankProficiency(grantKeys)]"
      >
        {{ t("backgrounds.editor.addProficiency") }}
      </BaseButton>
    </div>
  </div>
</template>
