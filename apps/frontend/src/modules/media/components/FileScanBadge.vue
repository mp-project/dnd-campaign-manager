<script setup lang="ts">
/** "Wird geprüft" or "Blockiert" for a file's scan state; nothing for a ready file. */
import { computed } from "vue";

import Badge from "@/components/base/Badge.vue";
import { useAppI18n } from "@/core/i18n";

import { type MediaFileStatus, scanStateOf } from "../fileScan";

const props = defineProps<{ status: MediaFileStatus | null | undefined }>();

const { t } = useAppI18n();
const state = computed(() => scanStateOf(props.status));
</script>

<template>
  <Badge
    v-if="state === 'pending'"
    tone="info"
    icon="ui-hourglass"
    :title="t('media.scan.pendingHint')"
  >
    {{ t("media.scan.pending") }}
  </Badge>
  <Badge
    v-else-if="state === 'blocked'"
    tone="danger"
    icon="ui-shield"
    :title="t('media.scan.blockedHint')"
  >
    {{ t("media.scan.blocked") }}
  </Badge>
</template>
