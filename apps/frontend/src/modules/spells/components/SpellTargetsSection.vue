<script setup lang="ts">
/**
 * What a spell targets: the caster, creatures or objects (how many), a point or an area with its
 * shape and size. Effects of the spell name a target by its key, so a target they use can't be
 * removed here (its values can change).
 */
import { computed } from "vue";

import BaseButton from "@/components/base/BaseButton.vue";
import FormField from "@/components/base/FormField.vue";
import IconButton from "@/components/base/IconButton.vue";
import SelectInput from "@/components/base/SelectInput.vue";
import TextInput from "@/components/base/TextInput.vue";
import ToggleSwitch from "@/components/base/ToggleSwitch.vue";
import { useAppI18n } from "@/core/i18n";

import {
  AREA_SHAPES,
  AREA_TARGETS,
  AREA_UNITS,
  blankTarget,
  COUNTED_TARGETS,
  type SpellErrors,
  type SpellForm,
  TARGET_TYPES,
} from "../spellEditing";

const form = defineModel<SpellForm>("form", { required: true });
const props = defineProps<{
  errors: SpellErrors;
  /** Errors at the rows' fields, by path (`targets.0.size`). */
  partErrors: Record<string, string>;
  /** Target keys the stored effects name. */
  usedKeys: readonly string[];
}>();

const { t } = useAppI18n();
// i18n-dynamic: spells.targetTypes.*, spells.editor.areaShapes.*, spells.editor.areaUnits.*, spells.editor.areaSizeHints.*
const options = <V extends string>(values: readonly V[], prefix: string) =>
  values.map((value) => ({ value, label: t(`${prefix}.${value}` as never) }));
const partError = (path: string) => props.partErrors[path] ?? "";
const used = computed(() => new Set(props.usedKeys));
</script>

<template>
  <div class="flex flex-col gap-3">
    <p class="meta">
      {{ t("spells.editor.targetsHint") }}
    </p>
    <p
      v-if="errors.targets && !Object.keys(partErrors).some((path) => path.startsWith('targets.'))"
      class="text-danger"
    >
      {{ errors.targets }}
    </p>
    <p
      v-if="!form.targets.length"
      class="meta"
    >
      {{ t("spells.editor.noTargets") }}
    </p>
    <fieldset
      v-for="(row, index) in form.targets"
      :key="row.key"
      class="card-sunk flex flex-col gap-3 p-4"
    >
      <legend class="sr-only">
        {{ t("spells.editor.targetN", { n: index + 1 }) }}
      </legend>
      <div class="flex items-start gap-2">
        <FormField
          v-slot="f"
          :label="t('spells.editor.targetType')"
          class="min-w-0 flex-1"
        >
          <SelectInput
            :id="f.id"
            v-model="row.targetType"
            :options="options(TARGET_TYPES, 'spells.targetTypes')"
          />
        </FormField>
        <IconButton
          icon="aktion-loeschen"
          size="sm"
          class="mt-7"
          :disabled="used.has(row.key)"
          :label="used.has(row.key) ? t('spells.editor.targetUsed') : t('spells.editor.removeTarget', { n: index + 1 })"
          @click="form.targets.splice(index, 1)"
        />
      </div>
      <div
        v-if="COUNTED_TARGETS.has(row.targetType)"
        class="grid gap-3 md:grid-cols-2"
      >
        <FormField
          v-slot="f"
          :label="t('spells.editor.minimumCount')"
          :error="partError(`targets.${index}.minimumCount`)"
        >
          <TextInput
            :id="f.id"
            v-model="row.minimumCount"
            inputmode="numeric"
            :invalid="f.invalid"
            :aria-describedby="f.describedby"
          />
        </FormField>
        <FormField
          v-slot="f"
          :label="t('spells.editor.maximumCount')"
          :hint="t('spells.editor.countHint')"
          :error="partError(`targets.${index}.maximumCount`)"
        >
          <TextInput
            :id="f.id"
            v-model="row.maximumCount"
            inputmode="numeric"
            :invalid="f.invalid"
            :aria-describedby="f.describedby"
          />
        </FormField>
      </div>
      <ToggleSwitch
        v-if="AREA_TARGETS.has(row.targetType) && row.targetType !== 'AREA'"
        v-model="row.hasArea"
        :label="t('spells.editor.withArea')"
      />
      <div
        v-if="row.targetType === 'AREA' || (AREA_TARGETS.has(row.targetType) && row.hasArea)"
        class="grid gap-3 md:grid-cols-3"
      >
        <FormField
          v-slot="f"
          :label="t('spells.editor.areaShape')"
        >
          <SelectInput
            :id="f.id"
            v-model="row.shape"
            :options="options(AREA_SHAPES, 'spells.editor.areaShapes')"
          />
        </FormField>
        <FormField
          v-slot="f"
          :label="t('spells.editor.areaSize')"
          :hint="t(`spells.editor.areaSizeHints.${row.shape}`)"
          required
          :error="partError(`targets.${index}.size`)"
        >
          <TextInput
            :id="f.id"
            v-model="row.size"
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
            v-model="row.unit"
            :options="options(AREA_UNITS, 'spells.editor.areaUnits')"
          />
        </FormField>
        <FormField
          v-if="row.shape === 'CYLINDER'"
          v-slot="f"
          :label="t('spells.editor.areaHeight')"
          required
          :error="partError(`targets.${index}.height`)"
        >
          <TextInput
            :id="f.id"
            v-model="row.height"
            inputmode="decimal"
            :invalid="f.invalid"
            :aria-describedby="f.describedby"
          />
        </FormField>
        <FormField
          v-if="row.shape === 'LINE'"
          v-slot="f"
          :label="t('spells.editor.areaWidth')"
          required
          :error="partError(`targets.${index}.width`)"
        >
          <TextInput
            :id="f.id"
            v-model="row.width"
            inputmode="decimal"
            :invalid="f.invalid"
            :aria-describedby="f.describedby"
          />
        </FormField>
      </div>
      <FormField
        v-slot="f"
        :label="t('spells.editor.targetDescription')"
        :error="partError(`targets.${index}.description`)"
      >
        <TextInput
          :id="f.id"
          v-model="row.description"
          :placeholder="t('spells.editor.targetDescriptionPlaceholder')"
          :invalid="f.invalid"
          :aria-describedby="f.describedby"
        />
      </FormField>
    </fieldset>
    <div>
      <BaseButton
        icon="aktion-hinzufuegen"
        @click="form.targets.push(blankTarget(form.targets))"
      >
        {{ t("spells.editor.addTarget") }}
      </BaseButton>
    </div>
  </div>
</template>
