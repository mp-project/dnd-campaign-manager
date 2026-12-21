<script setup lang="ts">
/** What was prepared for the session: content and agenda. */
import { computed } from "vue";

import { useAppI18n } from "@/core/i18n";

import SessionPreparation from "../components/SessionPreparation.vue";
import type { ChapterEmits, ChapterProps } from "./chapterProps";

const props = defineProps<ChapterProps>();
defineEmits<ChapterEmits>();

const { t } = useAppI18n();
const empty = computed(() => !!props.session && !props.session.agendaHtml && !props.session.preparedAssetIds.length);
</script>

<template>
  <div class="flow-block grid gap-6">
    <h1 class="chapter-title page-title">
      {{ t("game-table.chapters.preparation") }}
    </h1>
    <p
      v-if="empty"
      class="text-ink-2"
    >
      {{ t("game-table.preparation.empty") }}
    </p>
    <SessionPreparation
      v-if="session"
      :session="session"
    />
  </div>
</template>
