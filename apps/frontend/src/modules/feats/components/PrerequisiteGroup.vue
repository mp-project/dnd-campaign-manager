<script setup lang="ts">
/**
 * One group of a feat's prerequisites: whether all or one of its rows must hold, and the rows,
 * each a condition with its values or a nested group (shown by this component again, up to
 * `GROUP_MAX_DEPTH`). Every row can be negated ("nicht") and removed. Errors come by path
 * (`prerequisites.0.1.minimum`: the row's place in its groups, then the field).
 */
import { computed } from "vue";

import BaseButton from "@/components/base/BaseButton.vue";
import CheckBox from "@/components/base/CheckBox.vue";
import FormField from "@/components/base/FormField.vue";
import IconButton from "@/components/base/IconButton.vue";
import SegmentedControl from "@/components/base/SegmentedControl.vue";
import SelectInput from "@/components/base/SelectInput.vue";
import TextInput from "@/components/base/TextInput.vue";
import { useAppI18n } from "@/core/i18n";
import { useRuleLabels } from "@/core/rules/ruleLabels";
import { ABILITIES } from "@/core/rules/vocabulary";
import ContentReferenceInput from "@/modules/search/components/ContentReferenceInput.vue";

import { blankRow, CONDITION_TYPES, GROUP_MAX_DEPTH, type GroupForm, KNOWN_PROFICIENCIES, type PrerequisiteRow } from "../featPrerequisites";

const group = defineModel<GroupForm>({ required: true });
const props = defineProps<{
  campaignId: string;
  /** The feat itself, which can't be its own prerequisite. */
  featAssetId: string | null;
  /** Where the group's rows are reported (`prerequisites`, `prerequisites.2` …). */
  path: string;
  /** 1 for the top group. */
  depth: number;
  errors: Record<string, string>;
}>();

const { t } = useAppI18n();
const labels = useRuleLabels();
// i18n-dynamic: feats.editor.conditionTypes.*, feats.proficiencies.*, feats.editor.reference.*
const typeOptions = computed(() => [
  ...CONDITION_TYPES.map((value) => ({ value, label: t(`feats.editor.conditionTypes.${value}`) })),
  ...(props.depth < GROUP_MAX_DEPTH ? [{ value: "GROUP" as const, label: t("feats.editor.conditionTypes.GROUP") }] : []),
]);
const modeOptions = computed(() => [
  { value: "ALL" as const, label: t("feats.editor.groupModes.ALL") },
  { value: "ANY" as const, label: t("feats.editor.groupModes.ANY") },
]);
const abilityOptions = ABILITIES.map((value) => ({ value, label: labels.ability(value) }));
const proficiencyOptions = (current: string) =>
  [...new Set([...KNOWN_PROFICIENCIES, current])].map((value) => ({
    value,
    label: (KNOWN_PROFICIENCIES as readonly string[]).includes(value) ? t(`feats.proficiencies.${value as (typeof KNOWN_PROFICIENCIES)[number]}`) : value,
  }));
const error = (index: number, field: string) => props.errors[`${props.path}.${index}.${field}`] ?? "";
const fieldId = (row: PrerequisiteRow, field: string) => `prerequisite-${row.id}-${field}`;

/** A changed condition keeps nothing of the old one but its place and negation. */
function changeType(index: number, type: PrerequisiteRow["type"]): void {
  const row = group.value.rows[index]!;
  group.value.rows[index] = { ...blankRow(row.id, [], type), id: row.id, negated: row.negated };
}

function add(type: PrerequisiteRow["type"]): void {
  group.value.rows = [...group.value.rows, blankRow(props.path === "prerequisites" ? "p" : props.path, group.value.rows, type)];
}
</script>

<template>
  <div class="flex flex-col gap-3">
    <FormField
      v-if="group.rows.length > 1"
      :label="t('feats.editor.groupMode')"
    >
      <SegmentedControl
        v-model="group.mode"
        :options="modeOptions"
        :label="t('feats.editor.groupMode')"
      />
    </FormField>
    <fieldset
      v-for="(row, index) in group.rows"
      :key="row.id"
      class="flex flex-col gap-3 p-4"
      :class="depth % 2 === 1 ? 'card-sunk' : 'rounded-card border border-line'"
    >
      <legend class="sr-only">
        {{ t("feats.editor.conditionN", { n: index + 1 }) }}
      </legend>
      <div class="flex flex-wrap items-start gap-3">
        <FormField
          v-slot="f"
          :label="t('feats.editor.conditionType')"
          class="min-w-48 flex-1"
        >
          <SelectInput
            :id="f.id"
            :model-value="row.type"
            :options="typeOptions.some((option) => option.value === row.type) ? typeOptions : [...typeOptions, { value: row.type, label: t(`feats.editor.conditionTypes.${row.type}`) }]"
            @update:model-value="changeType(index, $event as PrerequisiteRow['type'])"
          />
        </FormField>
        <CheckBox
          v-model="row.negated"
          class="mt-6"
          :label="t('feats.editor.negated')"
        />
        <IconButton
          icon="aktion-loeschen"
          size="sm"
          class="mt-7"
          :label="t('feats.editor.removeCondition', { n: index + 1 })"
          @click="group.rows = group.rows.filter((_, at) => at !== index)"
        />
      </div>

      <div
        v-if="row.type === 'ABILITY_MIN'"
        class="grid gap-4 md:grid-cols-2"
      >
        <FormField
          v-slot="f"
          :label="t('feats.editor.ability')"
        >
          <SelectInput
            :id="f.id"
            v-model="row.ability"
            :options="abilityOptions"
          />
        </FormField>
        <FormField
          v-slot="f"
          :label="t('feats.editor.minimum')"
          required
          :error="error(index, 'minimum')"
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
      </div>
      <FormField
        v-else-if="row.type === 'PROFICIENCY'"
        v-slot="f"
        :label="t('feats.editor.proficiency')"
        :error="error(index, 'proficiency')"
      >
        <SelectInput
          :id="f.id"
          v-model="row.proficiency"
          :options="proficiencyOptions(row.proficiency)"
          :invalid="f.invalid"
          :aria-describedby="f.describedby"
        />
      </FormField>
      <div
        v-else-if="row.type === 'CLASS' || row.type === 'SPECIES' || row.type === 'FEAT'"
        class="grid gap-4"
        :class="row.type === 'CLASS' && 'md:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]'"
      >
        <FormField
          :label="t(`feats.editor.reference.${row.type}`)"
          required
          :error="error(index, 'assetId')"
        >
          <ContentReferenceInput
            :id="fieldId(row, 'asset')"
            v-model="row.assetId"
            :campaign-id="campaignId"
            :types="row.type === 'CLASS' ? ['CLASS'] : row.type === 'SPECIES' ? ['SPECIES', 'SPECIES_VARIANT'] : ['FEAT']"
            :icon="row.type === 'CLASS' ? 'nav-klassen' : row.type === 'SPECIES' ? 'nav-spezies' : 'nav-talente'"
            :exclude="row.type === 'FEAT' && featAssetId ? [featAssetId] : []"
            :invalid="!!error(index, 'assetId')"
          />
        </FormField>
        <FormField
          v-if="row.type === 'CLASS'"
          v-slot="f"
          :label="t('feats.editor.classLevel')"
          :hint="t('feats.editor.classLevelHint')"
          :error="error(index, 'minimumLevel')"
        >
          <TextInput
            :id="f.id"
            v-model="row.minimumLevel"
            inputmode="numeric"
            :invalid="f.invalid"
            :aria-describedby="f.describedby"
          />
        </FormField>
      </div>
      <FormField
        v-else-if="row.type === 'LEVEL'"
        v-slot="f"
        :label="t('feats.editor.characterLevel')"
        required
        :error="error(index, 'level')"
      >
        <TextInput
          :id="f.id"
          v-model="row.level"
          inputmode="numeric"
          :invalid="f.invalid"
          :aria-describedby="f.describedby"
          :aria-required="f.required || undefined"
        />
      </FormField>
      <div
        v-else-if="row.type === 'CUSTOM'"
        class="grid gap-4 md:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]"
      >
        <FormField
          v-slot="f"
          :label="t('feats.editor.customKey')"
          required
          :hint="t('feats.editor.customKeyHint')"
          :error="error(index, 'customKey')"
        >
          <TextInput
            :id="f.id"
            v-model="row.customKey"
            :invalid="f.invalid"
            :aria-describedby="f.describedby"
            :aria-required="f.required || undefined"
          />
        </FormField>
        <FormField
          v-slot="f"
          :label="t('feats.editor.customDescription')"
          required
          :error="error(index, 'description')"
        >
          <TextInput
            :id="f.id"
            v-model="row.description"
            :invalid="f.invalid"
            :aria-describedby="f.describedby"
            :aria-required="f.required || undefined"
          />
        </FormField>
      </div>
      <template v-else-if="row.type === 'GROUP'">
        <p
          v-if="error(index, 'group')"
          class="text-danger"
        >
          {{ error(index, "group") }}
        </p>
        <PrerequisiteGroup
          v-model="row.group"
          :campaign-id="campaignId"
          :feat-asset-id="featAssetId"
          :path="`${path}.${index}`"
          :depth="depth + 1"
          :errors="errors"
        />
      </template>
    </fieldset>
    <div class="flex flex-wrap gap-2">
      <BaseButton
        icon="aktion-hinzufuegen"
        @click="add('ABILITY_MIN')"
      >
        {{ t("feats.editor.addCondition") }}
      </BaseButton>
      <BaseButton
        v-if="depth < GROUP_MAX_DEPTH"
        icon="ui-list"
        @click="add('GROUP')"
      >
        {{ t("feats.editor.addGroup") }}
      </BaseButton>
    </div>
  </div>
</template>
