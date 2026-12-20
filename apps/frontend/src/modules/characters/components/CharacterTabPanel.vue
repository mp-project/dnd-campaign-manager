<script setup lang="ts">
/** The part of the sheet behind one of its tabs (`sheetTabs`): right half of the sheet and right page at the game table. */
import type { RouteLocationRaw } from "vue-router";

import { useCan } from "@/core/permissions/useCan";

import type { FullCharacter } from "../api";
import type { useCharacterInventory } from "../inventoryEditing";
import type { SheetTab } from "../routes";
import type { useCharacterState } from "../stateEditing";
import SheetDescription from "./SheetDescription.vue";
import SheetFeatures from "./SheetFeatures.vue";
import SheetInventory from "./SheetInventory.vue";
import SheetSpells from "./SheetSpells.vue";
import SheetValues from "./SheetValues.vue";

defineProps<{
  tab: SheetTab;
  campaignId: string;
  character: FullCharacter;
  editable: boolean;
  live: ReturnType<typeof useCharacterState>;
  inventory: ReturnType<typeof useCharacterInventory>;
  choicesTo: RouteLocationRaw;
  /** The build editor at its spells. */
  spellsTo: RouteLocationRaw;
}>();
const { role } = useCan();
</script>

<template>
  <SheetFeatures
    v-if="tab === 'features'"
    :character="character"
    :choose-to="editable ? choicesTo : null"
  />
  <SheetSpells
    v-else-if="tab === 'spells'"
    :campaign-id="campaignId"
    :character="character"
    :editing="live"
    :choose-to="editable ? spellsTo : null"
  />
  <SheetDescription
    v-else-if="tab === 'description'"
    :character="character"
    :editable="editable"
    :sees-gm-notes="role !== 'PLAYER'"
  />
  <SheetValues
    v-else-if="tab === 'values'"
    :character="character"
    :editable="editable"
  />
  <SheetInventory
    v-else
    :campaign-id="campaignId"
    :character="character"
    :inventory="inventory"
    :editing="live"
  />
</template>
