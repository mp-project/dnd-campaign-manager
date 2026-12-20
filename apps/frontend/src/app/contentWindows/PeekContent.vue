<script setup lang="ts">
/** The contents of a peek: the kind's body (`ContentView.body`) between where it comes from and its licence. */
import type { ContentView, PeekEntry } from "@/core/content/contentPeek";
import ContentLicenseNote from "@/modules/import-export/components/ContentLicenseNote.vue";
import ContentOriginNote from "@/modules/import-export/components/ContentOriginNote.vue";

defineProps<{ entry: PeekEntry; view: ContentView; contentId: string }>();
</script>

<template>
  <ContentOriginNote
    :campaign-id="entry.campaignId"
    :asset-id="entry.assetId"
  />
  <component
    :is="view.body"
    :campaign-id="entry.campaignId"
    v-bind="{ [view.idProp]: contentId }"
  />
  <ContentLicenseNote
    :campaign-id="entry.campaignId"
    :asset-id="entry.assetId"
  />
</template>
