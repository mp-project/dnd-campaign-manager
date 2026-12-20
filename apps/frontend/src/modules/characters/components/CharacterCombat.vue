<script setup lang="ts">
/**
 * What a character's player and game master look at all the time: hit points with the combat values,
 * and conditions, then attacks, what is used up, rests and the level. Left half of the sheet and left page at
 * the game table.
 */
import type { RouteLocationRaw } from "vue-router";

import type { FullCharacter } from "../api";
import type { useCharacterProgress } from "../progressEditing";
import type { useCharacterState } from "../stateEditing";
import CharacterLiveState from "./CharacterLiveState.vue";
import CharacterProgress from "./CharacterProgress.vue";
import CharacterRests from "./CharacterRests.vue";
import SheetAttacks from "./SheetAttacks.vue";
import SheetCombatValues from "./SheetCombatValues.vue";
import SheetResources from "./SheetResources.vue";

defineProps<{
  campaignId: string;
  character: FullCharacter;
  editable: boolean;
  live: ReturnType<typeof useCharacterState>;
  progress: ReturnType<typeof useCharacterProgress>;
  choicesTo: RouteLocationRaw;
}>();
</script>

<template>
  <div class="flex min-w-0 flex-col gap-4">
    <CharacterLiveState
      :character="character"
      :editing="live"
    >
      <SheetCombatValues
        :character="character"
        :editable="editable"
      />
    </CharacterLiveState>
    <SheetAttacks :character="character" />
    <SheetResources
      :character="character"
      :editing="live"
    />
    <CharacterRests
      :character="character"
      :editing="live"
    />
    <CharacterProgress
      :campaign-id="campaignId"
      :character="character"
      :progress="progress"
      :choices-to="choicesTo"
    />
  </div>
</template>
