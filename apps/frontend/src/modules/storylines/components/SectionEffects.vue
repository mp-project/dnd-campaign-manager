<script setup lang="ts">
/**
 * What should follow a scene, grouped by the outcome it follows ("Bei „Bestechen“", "Bei jedem
 * Ausgang", for an end "Am Ende"), each in words with its note. Only suggestions: the game master
 * takes each over at the game table. Used by the scene's view and the canvas's side panel.
 */
import { computed } from "vue";

import Icon from "@/components/base/Icon.vue";
import type { IconName } from "@/components/base/iconNames";
import { useAppI18n } from "@/core/i18n";

import { type EffectNames, effectGroups, useEffectText } from "../effects";
import type { EffectType, StorylineEffect } from "../sectionEditing";

const props = defineProps<{
  effects: readonly StorylineEffect[];
  outcomes: readonly { key: string; label: string }[];
  names: EffectNames;
  end?: boolean;
}>();

const { t } = useAppI18n();
const text = useEffectText(() => props.names);
const groups = computed(() => effectGroups(props.effects, props.outcomes));

const ICONS: Record<EffectType, IconName> = {
  FLAG: "ui-flag",
  QUEST_STATE: "nav-quests",
  REPUTATION: "ui-scale",
  ITEM: "nav-gegenstaende",
};
const headingOf = (label: string | null) =>
  label ? t("storylines.effects.atOutcome", { outcome: label }) : props.end ? t("storylines.effects.atEnd") : t("storylines.effects.atEvery");
</script>

<template>
  <div class="flex flex-col gap-3">
    <section
      v-for="group in groups"
      :key="group.outcomeKey ?? '*'"
      class="flex flex-col gap-1.5"
    >
      <p class="text-sm font-semibold text-earth">
        {{ headingOf(group.label) }}
      </p>
      <ul class="flex flex-col gap-1.5">
        <li
          v-for="effect in group.effects"
          :key="effect.key"
          class="flex items-start gap-2"
        >
          <Icon
            :name="ICONS[effect.type]"
            :size="16"
            class="mt-0.5 shrink-0 text-earth"
          />
          <span class="flex flex-col">
            <span class="text-ink">{{ text.textOf(effect) }}</span>
            <span
              v-if="effect.note"
              class="text-sm text-ink-3"
            >{{ effect.note }}</span>
          </span>
        </li>
      </ul>
    </section>
  </div>
</template>
