<script setup lang="ts">
/**
 * The app's version (`APP_VERSION`) in a thin line below the logo of the sidebar and the mobile
 * menu, closing the brand area with its divider, so testers can name what they saw. `compact` (collapsed sidebar) shows the number alone.
 */
import { APP_VERSION, appVersionLabel } from "@/core/appVersion";
import { useAppI18n } from "@/core/i18n";

defineProps<{ compact?: boolean }>();
const { t } = useAppI18n();
</script>

<template>
  <p
    class="num shrink-0 border-b border-navy-line pt-1.5 pb-2.5 text-[0.6875rem] leading-tight tracking-wide text-gold-bright/80"
    :class="compact ? 'text-center' : 'px-4'"
    :title="t('common.app.version', { version: appVersionLabel })"
  >
    {{ compact ? APP_VERSION.number : appVersionLabel }}
  </p>
</template>
