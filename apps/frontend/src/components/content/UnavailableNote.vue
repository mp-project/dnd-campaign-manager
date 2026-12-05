<script setup lang="ts">
/**
 * Says at a field why referenced content can't be followed (any longer): archived, not released to
 * players, or not available (deleted or hidden, never told apart). The reason comes from the API
 * (`unavailable` of `POST …/assets/lookup`), which names only what the viewer may know.
 */
import Icon from "@/components/base/Icon.vue";
import { useAppI18n } from "@/core/i18n";
import type { UnavailableReason } from "@/core/content/references";

defineProps<{ reason: UnavailableReason }>();
const { t } = useAppI18n();
</script>

<template>
  <p class="flex items-start gap-1.5 text-danger">
    <Icon
      name="ui-alert"
      :size="16"
      class="mt-0.5 shrink-0"
    />
    <!-- i18n-dynamic: common.unavailable.* -->
    <span>{{ t(`common.unavailable.${reason}`) }}</span>
  </p>
</template>
