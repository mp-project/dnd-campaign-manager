<script setup lang="ts">
/** The chronicle of the running session, with writing an entry. */
import { useAppI18n } from "@/core/i18n";
import SessionChronicle from "@/modules/chronicle/components/SessionChronicle.vue";

import type { ChapterEmits, ChapterProps } from "./chapterProps";

defineProps<ChapterProps>();
defineEmits<ChapterEmits>();

const { t } = useAppI18n();
</script>

<template>
  <div class="flow-block grid gap-5">
    <h1 class="chapter-title page-title">
      {{ t("game-table.chapters.chronicle") }}
    </h1>
    <SessionChronicle
      v-if="table.session"
      :campaign-id="campaignId"
      :session-id="table.session.id"
    />
  </div>
</template>
