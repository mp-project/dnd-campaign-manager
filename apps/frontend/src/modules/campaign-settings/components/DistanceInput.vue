<script setup lang="ts">
/**
 * A distance field of an editor: the form keeps feet (as text, like its other numbers), the field
 * shows and takes the campaign's unit (`useDistance`). What the person types stays as typed while
 * it means the same distance, so "9,5" isn't rewritten to "9,6" under their fingers.
 */
import { ref, watch } from "vue";

import TextInput from "@/components/base/TextInput.vue";

import { useDistance } from "../distance";

const model = defineModel<string>({ required: true });
defineOptions({ inheritAttrs: false });

const distance = useDistance();
const text = ref(distance.inputOf(model.value));

// Outside changes (stored data, another unit) replace the text; the field's own writes don't.
watch([model, distance.unit], () => {
  if (distance.feetTextOf(text.value) !== model.value) text.value = distance.inputOf(model.value);
});

function typed(value: string | number | null | undefined): void {
  text.value = String(value ?? "");
  model.value = distance.feetTextOf(text.value);
}
</script>

<template>
  <TextInput
    v-bind="$attrs"
    :model-value="text"
    inputmode="decimal"
    :suffix="distance.suffix.value"
    @update:model-value="typed"
  />
</template>
