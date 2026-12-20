<script setup lang="ts">
/**
 * What should follow a scene, as suggestions: each is taken over with a click (an item after
 * choosing who gets it) and changes flag, quest, reputation or inventory right away. Nothing happens
 * by itself. What was taken over stays, also when the outcome changes or the scene is taken back.
 */
import { computed, reactive } from "vue";

import Badge from "@/components/base/Badge.vue";
import BaseButton from "@/components/base/BaseButton.vue";
import Icon from "@/components/base/Icon.vue";
import type { IconName } from "@/components/base/iconNames";
import SelectInput from "@/components/base/SelectInput.vue";
import { useAppI18n } from "@/core/i18n";
import type { StorylineSection } from "@/modules/storylines/api";
import { type EffectNames, useEffectText } from "@/modules/storylines/effects";

import type { GameTableActions } from "../actions";
import { applyEffect, type TableCharacter, type TableVisit } from "../api";
import { suggestionsOf } from "../model";

const props = defineProps<{
  actions: GameTableActions;
  visit: Pick<TableVisit, "id" | "outcomeKey" | "appliedEffectKeys">;
  effects: StorylineSection["effects"];
  names: EffectNames;
  characters: readonly TableCharacter[];
}>();

const { t } = useAppI18n();
const text = useEffectText(() => props.names);
const suggestions = computed(() => suggestionsOf(props.effects, props.visit));
const receivers = computed(() => props.characters.map((character) => ({ value: character.assetId, label: character.name })));
const receiverOf = reactive<Record<string, string>>({});

const ICONS: Record<StorylineSection["effects"][number]["type"], IconName> = {
  FLAG: "ui-flag",
  QUEST_STATE: "nav-quests",
  REPUTATION: "ui-scale",
  ITEM: "nav-gegenstaende",
};

const apply = (key: string) => void props.actions.run((id) => applyEffect(id, props.visit.id, key, receiverOf[key] || null));
</script>

<template>
  <div
    v-if="suggestions.items.length || suggestions.waiting"
    class="grid gap-2 rounded-control border border-line bg-parchment-card px-4 py-3"
  >
    <h3 class="label flex items-center gap-1.5">
      <Icon
        name="ui-sparkle"
        :size="16"
        class="text-gold"
      />{{ t("game-table.effects.title") }}
    </h3>
    <ul
      v-if="suggestions.items.length"
      class="grid gap-2"
    >
      <li
        v-for="{ effect, applied, stale } in suggestions.items"
        :key="effect.key"
        class="flex flex-wrap items-center gap-x-3 gap-y-1.5"
      >
        <Icon
          :name="ICONS[effect.type]"
          :size="16"
          class="shrink-0 text-gold"
        />
        <span class="min-w-0 flex-1 basis-52">
          {{ text.textOf(effect) }}
          <span
            v-if="effect.note"
            class="meta block"
          >{{ effect.note }}</span>
          <span
            v-if="stale"
            class="meta block"
          >{{ t("game-table.effects.stale") }}</span>
        </span>
        <Badge
          v-if="applied"
          tone="ok"
          icon="ui-check"
        >
          {{ t("game-table.effects.applied") }}
        </Badge>
        <template v-else>
          <SelectInput
            v-if="effect.type === 'ITEM'"
            v-model="receiverOf[effect.key]"
            class="w-48"
            :options="receivers"
            :placeholder="t('game-table.effects.receiver')"
            :aria-label="t('game-table.effects.receiver')"
          />
          <BaseButton
            size="sm"
            icon="ui-check"
            :disabled="actions.busy.value || (effect.type === 'ITEM' && !receiverOf[effect.key])"
            @click="apply(effect.key)"
          >
            {{ t("game-table.effects.apply") }}
          </BaseButton>
        </template>
      </li>
    </ul>
    <p
      v-if="suggestions.waiting"
      class="meta"
    >
      {{ t("game-table.effects.waiting", suggestions.waiting, { count: suggestions.waiting }) }}
    </p>
  </div>
</template>
