<script setup lang="ts">
/**
 * Footer of a form page (not a drawer): discard first, the object-specific save on the right as
 * the primary action ("Kampagne speichern"); on mobile both side by side. `busy` while saving;
 * `unchanged` (nothing typed yet) disables both, so it is visible whether there is anything to save.
 * Messages after saving are the caller's (toast, field errors).
 * It sits inside the page's `<form @submit.prevent>`: save is the form's submit button, so Enter in a
 * field saves too; the form's submit handler does the saving.
 */
import BaseButton from "@/components/base/BaseButton.vue";
import { useAppI18n } from "@/core/i18n";

defineProps<{ saveLabel?: string; discardLabel?: string; busy?: boolean; unchanged?: boolean }>();
const emit = defineEmits<{ discard: [] }>();
const { t } = useAppI18n();
</script>

<template>
  <footer class="mt-6 flex gap-3 border-t border-gold/60 pt-4 md:justify-end md:pt-5">
    <BaseButton
      class="flex-1 md:min-w-40 md:flex-none"
      :disabled="busy || unchanged"
      @click="emit('discard')"
    >
      {{ discardLabel ?? t("common.actions.discard") }}
    </BaseButton>
    <BaseButton
      variant="primary"
      icon="aktion-speichern"
      :icon-size="22"
      class="flex-[1.4] md:min-w-56 md:flex-none"
      type="submit"
      :disabled="unchanged"
      :loading="busy"
    >
      {{ saveLabel ?? t("common.actions.save") }}
    </BaseButton>
  </footer>
</template>
