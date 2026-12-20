<script setup lang="ts">
/**
 * What a character's player and game master look at all the time: hit points with the combat values,
 * and conditions, then attacks, what is used up and rests. Left half of the sheet and left page at
 * the game table.
 */
import type { FullCharacter } from "../api";
import type { useCharacterState } from "../stateEditing";
import CharacterLiveState from "./CharacterLiveState.vue";
import CharacterRests from "./CharacterRests.vue";
import SheetAttacks from "./SheetAttacks.vue";
import SheetCombatValues from "./SheetCombatValues.vue";
import SheetResources from "./SheetResources.vue";

defineProps<{
  character: FullCharacter;
  editable: boolean;
  live: ReturnType<typeof useCharacterState>;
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
  </div>
</template>
