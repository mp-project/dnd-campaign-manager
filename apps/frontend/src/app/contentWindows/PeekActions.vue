<script setup lang="ts">
/** The buttons in a peek's head before closing: the content's language, and pinning it as a window (the peek closes). */
import IconButton from "@/components/base/IconButton.vue";
import type { PeekEntry } from "@/core/content/contentPeek";
import { usePinnedContent } from "@/core/content/pinnedContent";
import { useAppI18n } from "@/core/i18n";
import ContentLanguageToggle from "@/modules/import-export/components/ContentLanguageToggle.vue";

defineProps<{ entry: PeekEntry; canPin: boolean }>();

const { t } = useAppI18n();
const pins = usePinnedContent();
</script>

<template>
  <ContentLanguageToggle
    :campaign-id="entry.campaignId"
    :asset-id="entry.assetId"
  />
  <IconButton
    v-if="canPin"
    icon="ui-herausloesen"
    :label="pins.isPinned(entry.assetId) ? t('common.pinned.showPinned') : t('common.pinned.pin')"
    data-track="pinned.peek.pin"
    @click="pins.pin(entry, entry.key)"
  />
</template>
