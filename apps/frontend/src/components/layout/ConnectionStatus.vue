<script setup lang="ts">
/**
 * Note on navy when the app can't keep up to date: "Offline" (no network) or "Verbinde neu …" (the
 * live channel is away for a while; `useConnectionNotice`). Read out politely when it appears;
 * nothing shows while all is well. `compact` (mobile) shows only the icon, the text stays for
 * screen readers and as tooltip.
 */
import { computed } from "vue";

import Icon from "@/components/base/Icon.vue";
import { useAppI18n } from "@/core/i18n";
import { useConnectionNotice } from "@/core/realtime/connectionNotice";

defineProps<{ compact?: boolean }>();
const { t } = useAppI18n();
const notice = useConnectionNotice();
const text = computed(() =>
  notice.value === "offline" ? t("common.connection.offline") : notice.value === "reconnecting" ? t("common.connection.reconnecting") : "",
);
</script>

<template>
  <span
    role="status"
    aria-live="polite"
    class="inline-flex"
  >
    <span
      v-if="notice"
      class="inline-flex items-center gap-2 rounded-control border border-gold-light/60 px-2.5 py-1 text-[0.875rem] text-gold-light"
      :title="compact ? text : undefined"
    >
      <Icon
        :name="notice === 'offline' ? 'ui-alert' : 'ui-refresh'"
        :size="16"
        :class="notice === 'reconnecting' && 'connection-turning'"
      />
      <span :class="compact && 'sr-only'">{{ text }}</span>
    </span>
  </span>
</template>

<style scoped>
.connection-turning {
  animation: spin 1.6s linear infinite;
}
:root[data-reduced-motion] .connection-turning {
  animation: none;
}
</style>
