<script setup lang="ts">
/**
 * Size and movement of a species: the sizes a character may pick (with the one taken without a
 * choice), the walking speed every species has, and further ways to move with their own distance
 * or the walking speed's.
 */
import { computed } from "vue";

import BaseButton from "@/components/base/BaseButton.vue";
import CheckBox from "@/components/base/CheckBox.vue";
import FormField from "@/components/base/FormField.vue";
import IconButton from "@/components/base/IconButton.vue";
import SelectInput from "@/components/base/SelectInput.vue";
import TextInput from "@/components/base/TextInput.vue";
import ToggleSwitch from "@/components/base/ToggleSwitch.vue";
import { useAppI18n } from "@/core/i18n";
import { useRuleLabels } from "@/core/rules/ruleLabels";

import { SPECIES_SIZES, useSpeciesFormat } from "../format";
import { type MovementRow, OTHER_MOVEMENT_MODES, type SpeciesErrors, type SpeciesForm } from "../speciesEditing";

const form = defineModel<SpeciesForm>("form", { required: true });
const props = defineProps<{ errors: SpeciesErrors; partErrors: Record<string, string> }>();

const { t } = useAppI18n();
const format = useSpeciesFormat();
const rules = useRuleLabels();
const error = (path: string) => props.partErrors[path] ?? "";

type Size = (typeof SPECIES_SIZES)[number];
function toggleSize(size: Size, offered: boolean): void {
  const sizes = SPECIES_SIZES.filter((value) => (value === size ? offered : form.value.sizes.includes(value)));
  form.value.sizes = sizes;
  if (!sizes.includes(form.value.defaultSize as Size)) form.value.defaultSize = sizes[0] ?? "";
}
const defaultOptions = computed(() => form.value.sizes.map((value) => ({ value, label: format.size(value) })));

const freeModes = computed(() => OTHER_MOVEMENT_MODES.filter((mode) => !form.value.movements.some((row) => row.mode === mode)));
const modeOptions = (row: MovementRow) =>
  OTHER_MOVEMENT_MODES.filter((mode) => mode === row.mode || freeModes.value.includes(mode)).map((value) => ({ value, label: rules.movementMode(value) }));
function addMovement(): void {
  const mode = freeModes.value[0];
  if (mode) form.value.movements = [...form.value.movements, { mode, likeWalking: true, distance: "" }];
}
</script>

<template>
  <div class="flex flex-col gap-5">
    <fieldset class="flex flex-col gap-2">
      <legend class="text-sm font-semibold text-ink">
        {{ t("species.editor.sizes") }}
      </legend>
      <p class="meta">
        {{ t("species.editor.sizesHint") }}
      </p>
      <div
        class="grid grid-cols-2 gap-x-4 sm:grid-cols-4"
        data-field="sizes"
      >
        <CheckBox
          v-for="size in SPECIES_SIZES"
          :key="size"
          :model-value="form.sizes.includes(size)"
          :label="format.size(size)"
          @update:model-value="(value: boolean) => toggleSize(size, value)"
        />
      </div>
      <p
        v-if="errors.sizes"
        class="text-danger"
        role="alert"
      >
        {{ errors.sizes }}
      </p>
    </fieldset>
    <FormField
      v-if="form.sizes.length > 1"
      v-slot="f"
      :label="t('species.editor.defaultSize')"
      name="defaultSize"
      :hint="t('species.editor.defaultSizeHint')"
    >
      <SelectInput
        :id="f.id"
        v-model="form.defaultSize"
        :options="defaultOptions"
        :aria-describedby="f.describedby"
      />
    </FormField>

    <FormField
      v-slot="f"
      :label="t('species.editor.walk')"
      name="walk"
      required
      :hint="t('species.editor.walkHint')"
      :error="errors.walk"
      class="max-w-60"
    >
      <TextInput
        :id="f.id"
        v-model="form.walk"
        inputmode="numeric"
        :invalid="f.invalid"
        :aria-describedby="f.describedby"
        :aria-required="f.required || undefined"
      />
    </FormField>

    <fieldset class="flex flex-col gap-3">
      <legend class="text-sm font-semibold text-ink">
        {{ t("species.editor.movements") }}
      </legend>
      <p
        v-if="!form.movements.length"
        class="text-ink-2"
      >
        {{ t("species.editor.noMovements") }}
      </p>
      <div
        v-for="(row, index) in form.movements"
        :key="row.mode"
        class="card-sunk flex flex-wrap items-start gap-x-4 gap-y-2 p-3"
      >
        <FormField
          v-slot="f"
          :label="t('species.editor.movementMode')"
          class="w-44"
        >
          <SelectInput
            :id="f.id"
            v-model="row.mode"
            :options="modeOptions(row)"
          />
        </FormField>
        <ToggleSwitch
          v-model="row.likeWalking"
          class="mt-6"
          :label="t('species.editor.likeWalking')"
        />
        <FormField
          v-if="!row.likeWalking"
          v-slot="f"
          :label="t('species.editor.distance')"
          required
          :error="error(`movements.${index}.distance`)"
          class="w-32"
        >
          <TextInput
            :id="f.id"
            v-model="row.distance"
            inputmode="numeric"
            :invalid="f.invalid"
            :aria-describedby="f.describedby"
            :aria-required="f.required || undefined"
          />
        </FormField>
        <IconButton
          icon="aktion-loeschen"
          size="sm"
          class="mt-7 ml-auto"
          :label="t('species.editor.removeMovement', { mode: rules.movementMode(row.mode) })"
          @click="form.movements.splice(index, 1)"
        />
      </div>
      <div>
        <BaseButton
          icon="aktion-hinzufuegen"
          size="sm"
          :disabled="!freeModes.length"
          @click="addMovement"
        >
          {{ t("species.editor.addMovement") }}
        </BaseButton>
      </div>
    </fieldset>
  </div>
</template>
