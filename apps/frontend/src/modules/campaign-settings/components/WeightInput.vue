<script setup lang="ts">
/**
 * A weight field of an editor: the form keeps pounds (as text, like its other numbers), the field
 * shows and takes the campaign's unit (`useWeight`). What the person types stays as typed while
 * it means the same weight.
 */
import { ref, watch } from "vue";

import TextInput from "@/components/base/TextInput.vue";

import { useWeight } from "../weight";

const model = defineModel<string>({ required: true });
defineOptions({ inheritAttrs: false });

const weight = useWeight();
const text = ref(weight.inputOf(model.value));

// Outside changes (stored data, another unit) replace the text; the field's own writes don't.
watch([model, weight.unit], () => {
  if (weight.storedOf(text.value) !== model.value) text.value = weight.inputOf(model.value);
});

function typed(value: string | number | null | undefined): void {
  text.value = String(value ?? "");
  model.value = weight.storedOf(text.value);
}
</script>

<template>
  <TextInput
    v-bind="$attrs"
    :model-value="text"
    inputmode="decimal"
    :suffix="weight.suffix.value"
    @update:model-value="typed"
  />
</template>
