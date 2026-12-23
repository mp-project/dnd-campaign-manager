<script setup lang="ts">
/** The progress of an export under way: bar and steps, or "waiting" before the worker starts it. */
import { computed } from "vue";

import { useAppI18n } from "@/core/i18n";

import type { CampaignExport } from "../api";
import { progressShare } from "../model";

const props = defineProps<{ row: Pick<CampaignExport, "progress"> }>();

const { t } = useAppI18n();
const percent = computed(() => Math.round(progressShare(props.row) * 100));
</script>

<template>
  <div>
    <div
      class="h-2 w-full overflow-hidden rounded-full bg-parchment-sunk"
      role="progressbar"
      :aria-valuenow="percent"
      aria-valuemin="0"
      aria-valuemax="100"
      :aria-label="t('import-export.list.progress')"
    >
      <div
        class="h-full rounded-full bg-gold transition-[width]"
        :style="{ width: `${percent}%` }"
      />
    </div>
    <p class="meta mt-1 flex justify-between gap-2">
      <span>
        {{ row.progress.total > 0 ? t("import-export.list.steps", { done: row.progress.done, total: row.progress.total }) : t("import-export.list.waiting") }}
      </span>
      <span
        v-if="row.progress.total > 0"
        class="num"
      >{{ percent }} %</span>
    </p>
  </div>
</template>
