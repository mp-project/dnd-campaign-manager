<script setup lang="ts">
/**
 * One value of a type a feature knows (default of a parameter, step of a table): a number, dice
 * (count and die), a distance with its unit, yes/no, text, or content of the campaign.
 */
import { computed } from "vue";

import SelectInput from "@/components/base/SelectInput.vue";
import TextInput from "@/components/base/TextInput.vue";
import { useAppI18n } from "@/core/i18n";
import { useRuleLabels } from "@/core/rules/ruleLabels";
import ContentReferenceInput from "@/modules/search/components/ContentReferenceInput.vue";

import { DIE_FACE_VALUES, DISTANCE_UNITS, type ParameterType, type TypedValue } from "../featureParts";

const value = defineModel<TypedValue>({ required: true });
defineProps<{
  id: string;
  valueType: ParameterType;
  campaignId: string;
  invalid?: boolean;
  describedby?: string;
  /** A value may stay empty (a default), else every type needs one. */
  optional?: boolean;
}>();

const { t } = useAppI18n();
const rules = useRuleLabels();
const faces = computed(() => DIE_FACE_VALUES.map((face) => ({ value: face, label: rules.dice("", face) })));
// i18n-dynamic: features.editor.units.*
const units = computed(() => DISTANCE_UNITS.map((unit) => ({ value: unit, label: t(`features.editor.units.${unit}`) })));
const flags = computed(() => [
  { value: "", label: t("features.editor.noValue") },
  { value: "true", label: t("features.editor.yes") },
  { value: "false", label: t("features.editor.no") },
]);
</script>

<template>
  <SelectInput
    v-if="valueType === 'BOOLEAN'"
    :id="id"
    v-model="value.flag"
    :options="optional ? flags : flags.slice(1)"
    :invalid="invalid"
    :aria-describedby="describedby"
  />
  <ContentReferenceInput
    v-else-if="valueType === 'ASSET_REF'"
    :id="id"
    v-model="value.assetId"
    :campaign-id="campaignId"
    :types="['FEATURE', 'SPELL', 'FEAT', 'ITEM', 'CLASS', 'SPECIES', 'BACKGROUND']"
    icon="orig-verknuepfung"
    :invalid="invalid"
  />
  <div
    v-else-if="valueType === 'DIE' || valueType === 'DISTANCE'"
    class="flex items-start gap-2"
  >
    <TextInput
      :id="id"
      v-model="value.text"
      class="w-20"
      inputmode="decimal"
      :invalid="invalid"
      :aria-describedby="describedby"
    />
    <SelectInput
      v-if="valueType === 'DIE'"
      v-model="value.faces"
      class="w-28"
      :options="faces"
      :aria-label="t('features.editor.die')"
    />
    <SelectInput
      v-else
      v-model="value.unit"
      class="w-28"
      :options="units"
      :aria-label="t('features.editor.unit')"
    />
  </div>
  <TextInput
    v-else
    :id="id"
    v-model="value.text"
    :inputmode="valueType === 'TEXT' ? undefined : 'decimal'"
    :invalid="invalid"
    :aria-describedby="describedby"
  />
</template>
