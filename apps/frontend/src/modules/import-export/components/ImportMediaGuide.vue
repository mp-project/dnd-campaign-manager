<script setup lang="ts">
/**
 * How pictures come along with an import: the places in the ZIP file, what to mind, and a small
 * example file that can be imported as it is. In the format dialog and on the public help page.
 */
import { computed } from "vue";

import BaseButton from "@/components/base/BaseButton.vue";
import { useAppI18n } from "@/core/i18n";

import { MEDIA_RULES, PICTURE_EXAMPLE } from "../formatPackage";
import type { ImportGuide } from "../guide";
import { mediaLayout, pictureExampleEntries } from "../mediaExample";
import { downloadBlob, zipFiles } from "../zip";

/** `contentType`: the kind shown in the example; several kinds show the first one. */
const props = defineProps<{ guide: ImportGuide; contentType?: string }>();

// i18n-dynamic: import-export.formatInfo.mediaRules.*
const { t } = useAppI18n();
const kind = computed(() => props.guide.kinds.find((candidate) => candidate.contentType === props.contentType) ?? props.guide.kinds[0]);
const describedFile = computed(() => JSON.stringify(props.guide.media.example.file, null, 2));
const assignment = computed(() => JSON.stringify({ media: [props.guide.media.example.assignment] }, null, 2));

function download(): void {
  if (kind.value) downloadBlob(PICTURE_EXAMPLE, zipFiles(pictureExampleEntries(props.guide, kind.value)));
}
</script>

<template>
  <div
    v-if="kind"
    class="flex flex-col gap-3"
  >
    <p>{{ t("import-export.formatInfo.mediaLead") }}</p>
    <pre class="overflow-x-auto rounded-card border border-line bg-parchment-sunk p-3 text-[0.8125rem] leading-snug">{{ mediaLayout(guide, kind.contentType) }}</pre>
    <dl class="grid gap-3">
      <div class="min-w-0">
        <dt><code class="text-[0.875rem] font-semibold text-heading">{{ `data/${guide.media.dataFile}.json` }}</code></dt>
        <dd>
          <pre class="mt-1 overflow-x-auto rounded-card border border-line bg-parchment-sunk p-3 text-[0.8125rem] leading-snug">{{ `[${describedFile}]` }}</pre>
        </dd>
      </div>
      <div class="min-w-0">
        <dt><code class="text-[0.875rem] font-semibold text-heading">{{ `data/${kind.contentType}.json` }}</code></dt>
        <dd>
          <pre class="mt-1 overflow-x-auto rounded-card border border-line bg-parchment-sunk p-3 text-[0.8125rem] leading-snug">{{ assignment }}</pre>
        </dd>
      </div>
    </dl>
    <ul class="ms-5 list-disc space-y-1">
      <li
        v-for="rule in MEDIA_RULES"
        :key="rule"
      >
        {{ t(`import-export.formatInfo.mediaRules.${rule}`) }}
      </li>
    </ul>
    <BaseButton
      size="sm"
      icon="ui-download"
      class="self-start"
      data-track="import-export.formatInfo.pictureExample"
      @click="download"
    >
      {{ t("import-export.formatInfo.mediaDownload") }}
    </BaseButton>
  </div>
</template>
