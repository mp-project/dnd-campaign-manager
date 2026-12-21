<script setup lang="ts">
/** The short and the long rest of a character, for whoever may change its state. */
import { ref } from "vue";

import BaseButton from "@/components/base/BaseButton.vue";
import { useAppI18n } from "@/core/i18n";

import type { FullCharacter } from "../api";
import type { useCharacterState } from "../stateEditing";
import RestDialog from "./RestDialog.vue";

defineProps<{ character: FullCharacter; editing: ReturnType<typeof useCharacterState> }>();

const { t } = useAppI18n();
const rest = ref<"SHORT" | "LONG" | null>(null);
</script>

<template>
  <div
    v-if="editing.canChange.value"
    class="grid grid-cols-2 gap-2"
  >
    <BaseButton
      icon="ui-campfire"
      variant="dark"
      :disabled="editing.busy.value || character.state.deathSaves.dead"
      @click="rest = 'SHORT'"
    >
      {{ t("characters.state.shortRest") }}
    </BaseButton>
    <BaseButton
      icon="ui-moon"
      variant="dark"
      :disabled="editing.busy.value || character.state.deathSaves.dead"
      @click="rest = 'LONG'"
    >
      {{ t("characters.state.longRest") }}
    </BaseButton>
    <RestDialog
      v-if="rest"
      :kind="rest"
      :character="character"
      :editing="editing"
      @close="rest = null"
    />
  </div>
</template>
