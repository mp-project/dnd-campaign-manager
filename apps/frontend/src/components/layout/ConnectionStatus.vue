<script setup lang="ts">
/**
 * Note on navy when the app can't keep up to date: "Offline" (no network) or "Verbinde neu …" (the
 * live channel is away for a while; `useConnectionNotice`). Read out politely when it appears;
 * nothing shows while all is well. `compact` shows only the icon (`"mobile"`: only below `md`), the
 * text stays for screen readers and as tooltip. The icons are drawn inline, not from the sprite:
 * without network the sprite may not load, and "Offline" would be an empty box.
 */
import { computed } from "vue";

import { useAppI18n } from "@/core/i18n";
import { useConnectionNotice } from "@/core/realtime/connectionNotice";

defineProps<{ compact?: boolean | "mobile" }>();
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
      <svg
        width="16"
        height="16"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        stroke-width="1.75"
        stroke-linecap="round"
        stroke-linejoin="round"
        aria-hidden="true"
        focusable="false"
        :class="['shrink-0', notice === 'reconnecting' && 'connection-turning']"
      >
        <template v-if="notice === 'offline'">
          <path d="M12 3 2 20h20L12 3Z" />
          <path d="M12 10v4.5M12 17.4v.1" />
        </template>
        <template v-else>
          <path d="M20 5v5h-5M4 19v-5h5" />
          <path d="M18.5 9A7 7 0 0 0 6 7.5L4 10M5.5 15A7 7 0 0 0 18 16.5l2-2.5" />
        </template>
      </svg>
      <span :class="compact === true ? 'sr-only' : compact === 'mobile' ? 'max-md:sr-only' : undefined">{{ text }}</span>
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
