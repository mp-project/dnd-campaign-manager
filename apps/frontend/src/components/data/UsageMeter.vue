<script setup lang="ts">
/**
 * How much of a limit is used: label, "used of limit" and a bar. From 80 % the bar warns, at the
 * limit it turns red. The texts come formatted from the page (bytes, counts); a limit of 0 shows
 * an empty bar.
 */
import { computed } from "vue";

import { useAppI18n } from "@/core/i18n";

const props = defineProps<{ label: string; used: number; limit: number; usedText: string; limitText: string }>();
const { t } = useAppI18n();

const share = computed(() => (props.limit > 0 ? Math.min(1, props.used / props.limit) : props.used > 0 ? 1 : 0));
const tone = computed(() => (share.value >= 1 ? "full" : share.value >= 0.8 ? "high" : "ok"));
const text = computed(() => t("common.usage.ofLimit", { used: props.usedText, limit: props.limitText }));
</script>

<template>
  <div class="grid gap-1.5">
    <div class="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5">
      <span class="text-ink">{{ label }}</span>
      <span
        class="text-[0.875rem]"
        :class="tone === 'full' ? 'text-danger' : 'text-ink-2'"
      >{{ text }}</span>
    </div>
    <div
      class="h-2.5 w-full overflow-hidden rounded-full bg-neutral-soft"
      role="meter"
      :aria-valuenow="used"
      aria-valuemin="0"
      :aria-valuemax="limit"
      :aria-label="label"
      :aria-valuetext="text"
    >
      <div
        class="h-full rounded-full motion-safe:transition-[width]"
        :class="tone === 'full' ? 'bg-danger' : tone === 'high' ? 'bg-warn' : 'bg-brand'"
        :style="{ width: `${share * 100}%` }"
      />
    </div>
  </div>
</template>
