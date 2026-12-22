<script setup lang="ts">
/**
 * The numbers asked for in a fight, each on a shape of its own (`ValueEmblem`): armor class, hit point maximum, initiative, speed, proficiency
 * bonus and passive perception, each changed in the value editor with `editable`.
 */
import { computed, toRef } from "vue";

import EditableValue from "@/components/base/EditableValue.vue";
import Icon from "@/components/base/Icon.vue";
import { useAppI18n } from "@/core/i18n";

import type { FullCharacter } from "../api";
import { plainValues } from "../sheetEditing";
import { useValueOverride } from "../valueOverride";
import ValueEmblem, { type EmblemShape } from "./ValueEmblem.vue";

const props = defineProps<{ character: FullCharacter; editable: boolean }>();
const { t } = useAppI18n();
const { editing, ranges, shown, edit } = useValueOverride(toRef(props, "character") as never);
const sheet = computed(() => props.character.computed.sheet);

const SHAPES: Record<string, EmblemShape> = {
  armorClass: "shield",
  maxHitPoints: "heart",
  initiative: "bolt",
  speed: "steps",
  proficiencyBonus: "cap",
  passivePerception: "eye",
};
// i18n-dynamic: characters.sheet.values.*
const labelOf = (key: string) => t(`characters.sheet.values.${key}` as never);
</script>

<template>
  <ul
    class="grid grid-cols-3 gap-x-2 gap-y-4 border-y border-line py-4"
    :aria-label="t('characters.sheet.combat')"
  >
    <li
      v-for="entry in plainValues(sheet)"
      :key="entry.key"
      class="flex min-w-0 flex-col items-stretch gap-1 text-center"
    >
      <EditableValue
        v-if="entry.value"
        block
        :editable="editable"
        :label="t('characters.sheet.editValue', { value: labelOf(entry.key) })"
        @edit="edit($event, labelOf(entry.key), entry.value!, (value) => editing.override(entry.key, value), ranges[entry.key]!)"
      >
        <ValueEmblem
          :shape="SHAPES[entry.key] ?? 'eye'"
          :value="shown(entry.key, entry.value.value)"
        />
      </EditableValue>
      <ValueEmblem
        v-else
        :shape="SHAPES[entry.key] ?? 'eye'"
        value="–"
        class="opacity-60"
      />
      <span class="text-[0.75rem] leading-tight text-ink-2 hyphens-auto @sm:text-[0.8125rem]">{{ labelOf(entry.key) }}</span>
      <span
        v-if="entry.value?.overridden"
        class="meta inline-flex items-center justify-center gap-1"
      >
        <Icon
          name="aktion-bearbeiten"
          :size="14"
        />{{ t("characters.sheet.overridden", { value: shown(entry.key, entry.value.computed) }) }}
      </span>
    </li>
  </ul>
</template>
