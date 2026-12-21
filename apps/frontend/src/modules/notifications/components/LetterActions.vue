<script setup lang="ts">
/** Deleting and archiving (or bringing back) the open letter, below it. */
import BaseButton from "@/components/base/BaseButton.vue";
import { useAppI18n } from "@/core/i18n";

import type { Letter } from "../api";

defineProps<{ letter: Letter; busy: boolean }>();
const emit = defineEmits<{ remove: []; archive: []; restore: [] }>();

const { t } = useAppI18n();
</script>

<template>
  <div class="flex flex-wrap gap-2">
    <BaseButton
      v-if="!letter.archivedAt"
      icon="orig-truhe"
      :disabled="busy"
      @click="emit('archive')"
    >
      {{ t("notifications.letter.archive") }}
    </BaseButton>
    <BaseButton
      v-else
      icon="ui-refresh"
      :disabled="busy"
      @click="emit('restore')"
    >
      {{ t("notifications.letter.restore") }}
    </BaseButton>
    <BaseButton
      variant="ghost"
      icon="aktion-loeschen"
      class="text-danger"
      :disabled="busy"
      @click="emit('remove')"
    >
      {{ t("notifications.letter.delete") }}
    </BaseButton>
  </div>
</template>
