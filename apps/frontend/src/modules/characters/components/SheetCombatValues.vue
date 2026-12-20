<script setup lang="ts">
/**
 * The numbers asked for in a fight: armor class, hit point maximum, initiative, speed, proficiency
 * bonus and passive perception, each changed in the value editor with `editable`.
 */
import { computed, toRef } from "vue";

import EditableValue from "@/components/base/EditableValue.vue";
import Icon from "@/components/base/Icon.vue";
import { useAppI18n } from "@/core/i18n";

import type { FullCharacter } from "../api";
import { plainValues } from "../sheetEditing";
import { useValueOverride } from "../valueOverride";

const props = defineProps<{ character: FullCharacter; editable: boolean }>();
const { t } = useAppI18n();
const { editing, ranges, shown, edit } = useValueOverride(toRef(props, "character") as never);
const sheet = computed(() => props.character.computed.sheet);

// i18n-dynamic: characters.sheet.values.*
const labelOf = (key: string) => t(`characters.sheet.values.${key}` as never);
</script>

<template>
  <ul
    class="grid grid-cols-3 gap-2"
    :aria-label="t('characters.sheet.combat')"
  >
    <li
      v-for="entry in plainValues(sheet)"
      :key="entry.key"
      class="card-sunk flex min-w-0 flex-col items-center justify-between gap-1 px-1 py-2.5 text-center"
    >
      <span class="text-[0.75rem] leading-tight text-ink-2 hyphens-auto @sm:text-[0.8125rem]">{{ labelOf(entry.key) }}</span>
      <EditableValue
        v-if="entry.value"
        :editable="editable"
        :label="t('characters.sheet.editValue', { value: labelOf(entry.key) })"
        @edit="edit($event, labelOf(entry.key), entry.value!, (value) => editing.override(entry.key, value), ranges[entry.key]!)"
      >
        <span class="font-display text-[1.25rem] leading-none whitespace-nowrap @sm:text-[1.5rem]">{{ shown(entry.key, entry.value.value) }}</span>
      </EditableValue>
      <span
        v-else
        class="text-ink-3"
      >–</span>
      <span
        v-if="entry.value?.overridden"
        class="meta inline-flex items-center gap-1"
      >
        <Icon
          name="aktion-bearbeiten"
          :size="14"
        />{{ t("characters.sheet.overridden", { value: shown(entry.key, entry.value.computed) }) }}
      </span>
    </li>
  </ul>
</template>
