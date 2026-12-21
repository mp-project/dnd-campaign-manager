<script setup lang="ts">
/** The globe in the head of content editors: opens the content's translations (`ContentTranslationDialog`). */
import { ref } from "vue";

import IconButton from "@/components/base/IconButton.vue";
import { useAppI18n } from "@/core/i18n";

import ContentTranslationDialog from "./ContentTranslationDialog.vue";

defineProps<{ campaignId: string | null | undefined; assetId: string }>();
const { t } = useAppI18n();
const open = ref(false);
</script>

<template>
  <IconButton
    v-if="campaignId"
    icon="ui-globe"
    size="lg"
    :label="t('common.contentLanguage.translate')"
    data-track="content.translation.open"
    @click="open = true"
  />
  <ContentTranslationDialog
    v-if="open && campaignId"
    v-model="open"
    :campaign-id="campaignId"
    :asset-id="assetId"
  />
</template>
