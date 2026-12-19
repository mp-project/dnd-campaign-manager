<script setup lang="ts">
/**
 * A formula of a feature as typed text (`1 + proficiencyBonus`, `max(1, ability.wis.modifier)`),
 * with a menu that inserts the values it may use, named in words.
 */
import { computed } from "vue";

import DropdownMenu, { type DropdownItem } from "@/components/base/DropdownMenu.vue";
import TextInput from "@/components/base/TextInput.vue";
import { useAppI18n } from "@/core/i18n";

import { useVariableLabels } from "../variables";

const model = defineModel<string>({ required: true });
const props = defineProps<{ id: string; variables: readonly string[]; invalid?: boolean; describedby?: string; placeholder?: string; optionNames?: ReadonlyMap<string, string> }>();

const { t } = useAppI18n();
const labelOf = useVariableLabels(() => props.optionNames);

function insert(key: string): void {
  const current = model.value.trim();
  model.value = current === "" || /[-+*/(,]$/.test(current) ? `${current}${current ? " " : ""}${key}` : `${current} + ${key}`;
}

const items = computed<DropdownItem[]>(() => props.variables.map((key) => ({ label: `${labelOf(key)} · ${key}`, action: () => insert(key) })));
</script>

<template>
  <div class="flex items-start gap-2">
    <TextInput
      :id="id"
      v-model="model"
      class="min-w-0 flex-1 font-mono"
      spellcheck="false"
      autocomplete="off"
      :placeholder="placeholder"
      :invalid="invalid"
      :aria-describedby="describedby"
    />
    <DropdownMenu
      :items="items"
      :label="t('features.editor.insertValue')"
    />
  </div>
</template>
