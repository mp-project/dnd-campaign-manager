<script setup lang="ts">
/**
 * How a whole campaign is built as an import file: how a storyline, its scenes and its canvas
 * belong together, every data file with its fields on demand, and a complete example campaign that
 * can be imported as it is. In the format dialog and on the public help page.
 */
import { computed, reactive } from "vue";

import BaseButton from "@/components/base/BaseButton.vue";
import Icon from "@/components/base/Icon.vue";
import { useAppI18n } from "@/core/i18n";

import { CAMPAIGN_EXAMPLE, campaignFiles, STORYLINE_RULES, storylineExample } from "../campaignGuide";
import type { ImportGuide } from "../guide";
import { campaignExampleEntries } from "../mediaExample";
import { importKindKey } from "../model";
import { downloadBlob, zipFiles } from "../zip";
import ImportFieldList from "./ImportFieldList.vue";

const props = defineProps<{ guide: ImportGuide }>();

// i18n-dynamic: import-export.formatInfo.storylineRules.*, import-export.formatInfo.campaignFiles.*
const { t } = useAppI18n();
const opened = reactive(new Set<string>());
const pieces = computed(() => storylineExample(props.guide).map(({ file, records }) => ({ file, text: JSON.stringify(records, null, 2) })));
const files = computed(() =>
  campaignFiles(props.guide).map((file) => ({
    file,
    name: props.guide.kinds.some((kind) => kind.contentType === file.contentType)
      ? t(importKindKey(file.contentType))
      : t(`import-export.formatInfo.campaignFiles.${file.contentType}` as "import-export.formatInfo.campaignFiles.storylines"),
  })),
);

function toggled(key: string, event: Event): void {
  if ((event.target as HTMLDetailsElement).open) opened.add(key);
}

function download(): void {
  downloadBlob(CAMPAIGN_EXAMPLE, zipFiles(campaignExampleEntries(props.guide)));
}
</script>

<template>
  <div class="flex flex-col gap-4">
    <p>{{ t("import-export.formatInfo.campaignLead") }}</p>
    <BaseButton
      size="sm"
      icon="ui-download"
      class="self-start"
      data-track="import-export.formatInfo.campaignExample"
      @click="download"
    >
      {{ t("import-export.formatInfo.campaignDownload") }}
    </BaseButton>
    <section class="flex flex-col gap-2">
      <h4 class="font-semibold text-heading">
        {{ t("import-export.formatInfo.storylineTitle") }}
      </h4>
      <p>{{ t("import-export.formatInfo.storylineLead") }}</p>
      <ul class="ms-5 list-disc space-y-1">
        <li
          v-for="rule in STORYLINE_RULES"
          :key="rule"
        >
          {{ t(`import-export.formatInfo.storylineRules.${rule}`) }}
        </li>
      </ul>
      <details
        v-for="piece in pieces"
        :key="piece.file"
        class="rounded-control border border-line bg-parchment-card"
      >
        <summary class="flex min-h-11 cursor-pointer items-center gap-2 rounded-control px-3 py-2 outline-offset-2 focus-visible:outline-2 focus-visible:outline-primary">
          <span class="min-w-0 flex-1">{{ t("import-export.formatInfo.pieceOf") }} <code class="font-semibold break-all text-heading">{{ `data/${piece.file}.json` }}</code></span>
          <Icon
            name="ui-chevron-down"
            :size="16"
            class="marker shrink-0"
          />
        </summary>
        <pre class="overflow-x-auto border-t border-line bg-parchment-sunk p-3 text-[0.8125rem] leading-snug">{{ piece.text }}</pre>
      </details>
    </section>
    <section class="flex flex-col gap-2">
      <h4 class="font-semibold text-heading">
        {{ t("import-export.formatInfo.campaignFilesTitle") }}
      </h4>
      <p class="meta">
        {{ t("import-export.formatInfo.campaignFilesLead") }}
      </p>
      <details
        v-for="{ file, name } in files"
        :key="file.contentType"
        class="rounded-control border border-line bg-parchment-card"
        @toggle="toggled(file.contentType, $event)"
      >
        <summary class="flex min-h-11 cursor-pointer items-center gap-2 rounded-control px-3 py-2 outline-offset-2 focus-visible:outline-2 focus-visible:outline-primary">
          <span class="min-w-0 flex-1">
            <code class="font-semibold break-all text-heading">{{ `${file.contentType}.json` }}</code>
            <span class="block text-[0.875rem] text-ink-2">{{ name }}</span>
          </span>
          <Icon
            name="ui-chevron-down"
            :size="16"
            class="marker shrink-0"
          />
        </summary>
        <ImportFieldList
          v-if="opened.has(file.contentType)"
          class="border-t border-line p-3"
          :guide="guide"
          :kind="file"
          :kind-name="`${file.contentType}.json`"
          campaign
        />
      </details>
    </section>
  </div>
</template>

<style scoped>
summary {
  list-style: none;
}
summary::-webkit-details-marker {
  display: none;
}
details[open] > summary .marker {
  rotate: 180deg;
}
</style>
