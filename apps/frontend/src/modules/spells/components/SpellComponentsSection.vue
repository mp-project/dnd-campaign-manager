<script setup lang="ts">
/**
 * The components of a spell: verbal, somatic and material, the materials with their cost (only a
 * component with a cost can be consumed; only one without can be replaced by a focus) and the
 * requirements besides them (a focus, a free hand, something special).
 */
import BaseButton from "@/components/base/BaseButton.vue";
import CheckBox from "@/components/base/CheckBox.vue";
import FormField from "@/components/base/FormField.vue";
import IconButton from "@/components/base/IconButton.vue";
import SelectInput from "@/components/base/SelectInput.vue";
import TextInput from "@/components/base/TextInput.vue";
import ToggleSwitch from "@/components/base/ToggleSwitch.vue";
import { useAppI18n } from "@/core/i18n";

import { CURRENCIES } from "@/core/rules/vocabulary";
import { blankMaterial, REQUIREMENT_TYPES, type SpellErrors, type SpellForm } from "../spellEditing";
import { numberOf } from "../spellParts";

const form = defineModel<SpellForm>("form", { required: true });
const props = defineProps<{
  errors: SpellErrors;
  /** Errors at the rows' fields, by path (`materials.0.costAmount`). */
  partErrors: Record<string, string>;
}>();

const { t } = useAppI18n();
// i18n-dynamic: common.rules.currencies.*, spells.requirements.*
const options = <V extends string>(values: readonly V[], prefix: string) =>
  values.map((value) => ({ value, label: t(`${prefix}.${value}` as never) }));
const partError = (path: string) => props.partErrors[path] ?? "";
const costed = (index: number) => numberOf(form.value.materials[index]?.costAmount ?? "") !== null;
/** Each requirement once: a new one takes the first kind not listed yet. */
const freeRequirement = () => REQUIREMENT_TYPES.find((type) => !form.value.requirements.some((row) => row.type === type));

function toggleMaterial(on: boolean): void {
  form.value.componentMaterial = on;
  if (on && form.value.materials.length === 0) form.value.materials.push(blankMaterial());
}
</script>

<template>
  <div class="flex flex-col gap-5">
    <section
      class="flex flex-col gap-1"
      :aria-label="t('spells.editor.components')"
    >
      <ToggleSwitch
        v-model="form.componentVerbal"
        :label="t('spells.editor.verbal')"
        :description="t('spells.editor.verbalHint')"
      />
      <ToggleSwitch
        v-model="form.componentSomatic"
        :label="t('spells.editor.somatic')"
        :description="t('spells.editor.somaticHint')"
      />
      <ToggleSwitch
        :model-value="form.componentMaterial"
        :label="t('spells.editor.material')"
        :description="t('spells.editor.materialHint')"
        @update:model-value="toggleMaterial"
      />
      <p
        v-if="errors.componentMaterial"
        class="text-danger"
      >
        {{ errors.componentMaterial }}
      </p>
    </section>

    <section
      v-if="form.componentMaterial"
      class="flex flex-col gap-3"
      :aria-label="t('spells.editor.materials')"
    >
      <h3 class="editor-subheading">
        {{ t("spells.editor.materials") }}
      </h3>
      <fieldset
        v-for="(row, index) in form.materials"
        :key="index"
        class="card-sunk flex flex-col gap-3 p-4"
      >
        <legend class="sr-only">
          {{ t("spells.editor.materialN", { n: index + 1 }) }}
        </legend>
        <div class="flex items-start gap-2">
          <FormField
            v-slot="f"
            :label="t('spells.editor.materialDescription')"
            required
            :error="partError(`materials.${index}.description`)"
            class="min-w-0 flex-1"
          >
            <TextInput
              :id="f.id"
              v-model="row.description"
              :placeholder="t('spells.editor.materialPlaceholder')"
              :invalid="f.invalid"
              :aria-describedby="f.describedby"
            />
          </FormField>
          <IconButton
            icon="aktion-loeschen"
            size="sm"
            class="mt-7"
            :label="t('spells.editor.removeMaterial', { n: index + 1 })"
            @click="form.materials.splice(index, 1)"
          />
        </div>
        <div class="grid gap-3 md:grid-cols-2">
          <FormField
            v-slot="f"
            :label="t('spells.editor.materialCost')"
            :hint="t('spells.editor.materialCostHint')"
            :error="partError(`materials.${index}.costAmount`)"
          >
            <TextInput
              :id="f.id"
              v-model="row.costAmount"
              inputmode="decimal"
              :invalid="f.invalid"
              :aria-describedby="f.describedby"
            />
          </FormField>
          <FormField
            v-if="costed(index)"
            v-slot="f"
            :label="t('spells.editor.currency')"
          >
            <SelectInput
              :id="f.id"
              v-model="row.currency"
              :options="options(CURRENCIES, 'common.rules.currencies')"
            />
          </FormField>
        </div>
        <CheckBox
          v-if="costed(index)"
          v-model="row.consumed"
          :label="t('spells.editor.consumed')"
        />
        <CheckBox
          v-else
          v-model="row.replaceableByFocus"
          :label="t('spells.editor.focusAllowed')"
        />
      </fieldset>
      <div>
        <BaseButton
          icon="aktion-hinzufuegen"
          :disabled="form.materials.length >= 10"
          @click="form.materials.push(blankMaterial())"
        >
          {{ t("spells.editor.addMaterial") }}
        </BaseButton>
      </div>
    </section>

    <section
      class="flex flex-col gap-3"
      :aria-label="t('spells.editor.requirements')"
    >
      <h3 class="editor-subheading">
        {{ t("spells.editor.requirements") }}
      </h3>
      <p class="meta">
        {{ t("spells.editor.requirementsHint") }}
      </p>
      <div
        v-for="(row, index) in form.requirements"
        :key="index"
        class="grid gap-3 md:grid-cols-[minmax(0,1fr)_minmax(0,2fr)_auto] md:items-start"
      >
        <FormField
          v-slot="f"
          :label="t('spells.editor.requirementType')"
          :error="partError(`requirements.${index}.type`)"
        >
          <SelectInput
            :id="f.id"
            v-model="row.type"
            :options="options(REQUIREMENT_TYPES, 'spells.requirements')"
            :invalid="f.invalid"
            :aria-describedby="f.describedby"
          />
        </FormField>
        <FormField
          v-slot="f"
          :label="t('spells.editor.requirementDetails')"
          :required="row.type === 'SPECIAL'"
          :error="partError(`requirements.${index}.details`)"
        >
          <TextInput
            :id="f.id"
            v-model="row.details"
            :invalid="f.invalid"
            :aria-describedby="f.describedby"
          />
        </FormField>
        <IconButton
          icon="aktion-loeschen"
          size="sm"
          class="md:mt-7"
          :label="t('spells.editor.removeRequirement', { n: index + 1 })"
          @click="form.requirements.splice(index, 1)"
        />
      </div>
      <div>
        <BaseButton
          icon="aktion-hinzufuegen"
          :disabled="!freeRequirement()"
          @click="form.requirements.push({ type: freeRequirement()!, details: '' })"
        >
          {{ t("spells.editor.addRequirement") }}
        </BaseButton>
      </div>
    </section>
  </div>
</template>

<style scoped>
.editor-subheading {
  font-family: var(--font-heading);
  font-size: 1.125rem;
  font-weight: 700;
  color: var(--color-brand);
}
</style>
