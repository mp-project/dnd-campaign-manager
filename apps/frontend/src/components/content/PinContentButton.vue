<script setup lang="ts">
/**
 * The arrow up and out in the head of a content dialog: pins the content as a window
 * (`usePinnedContent`) and says `pinned`, so the dialog can close. Shows only where pinned windows
 * do (the pages of a campaign).
 */
import IconButton from "@/components/base/IconButton.vue";
import { usePinAction } from "@/core/content/pinAction";
import { useAppI18n } from "@/core/i18n";

const props = defineProps<{ assetId: string; assetType: string }>();
const emit = defineEmits<{ pinned: [] }>();

const { t } = useAppI18n();
const action = usePinAction(props.assetType);

function pin(): void {
  action.pin(props.assetId);
  emit("pinned");
}
</script>

<template>
  <IconButton
    v-if="action.available()"
    icon="ui-herausloesen"
    :label="action.isPinned(assetId) ? t('common.pinned.showPinned') : t('common.pinned.pin')"
    data-track="pinned.dialog.pin"
    @click="pin"
  />
</template>
