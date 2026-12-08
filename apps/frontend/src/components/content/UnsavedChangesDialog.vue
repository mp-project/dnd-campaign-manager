<script setup lang="ts">
/**
 * "Discard changes?" before unsaved input goes (closing an editor, another tab, another note).
 * Driven by `useLeaveGuard`: "keep editing" stays (also Esc and the backdrop), "discard" goes on.
 */
import BaseButton from "@/components/base/BaseButton.vue";
import ModalDialog from "@/components/content/ModalDialog.vue";
import { useAppI18n } from "@/core/i18n";
import type { LeaveGuard } from "@/core/ui/leaveGuard";

const props = defineProps<{ guard: Pick<LeaveGuard, "asking" | "stay" | "leave"> }>();
const { t } = useAppI18n();

function onOpen(open: boolean): void {
  if (!open) props.guard.stay();
}
</script>

<template>
  <ModalDialog
    :model-value="guard.asking.value"
    :title="t('common.unsaved.title')"
    width="480px"
    @update:model-value="onOpen"
  >
    <p>{{ t("common.unsaved.text") }}</p>
    <template #footer>
      <BaseButton @click="guard.stay()">
        {{ t("common.unsaved.stay") }}
      </BaseButton>
      <BaseButton
        variant="danger"
        @click="guard.leave()"
      >
        {{ t("common.unsaved.leave") }}
      </BaseButton>
    </template>
  </ModalDialog>
</template>
