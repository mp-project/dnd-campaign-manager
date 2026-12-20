<script setup lang="ts">
/** The buttons in a peek's head before closing: the content's language, showing it on the players' board (at the game table), and pinning it as a window (the peek closes). */
import { useRoute } from "vue-router";

import IconButton from "@/components/base/IconButton.vue";
import type { PeekEntry } from "@/core/content/contentPeek";
import { usePinnedContent } from "@/core/content/pinnedContent";
import { useAppI18n } from "@/core/i18n";
import ShowOnBoardButton from "@/modules/game-table/components/ShowOnBoardButton.vue";
import ContentLanguageToggle from "@/modules/import-export/components/ContentLanguageToggle.vue";

defineProps<{ entry: PeekEntry; canPin: boolean; title: string }>();

const { t } = useAppI18n();
const route = useRoute();
const pins = usePinnedContent();
</script>

<template>
  <ShowOnBoardButton
    v-if="route.name === 'game-table'"
    compact
    :campaign-id="entry.campaignId"
    :asset-id="entry.assetId"
    :asset-type="entry.assetType"
    :name="title"
  />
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
