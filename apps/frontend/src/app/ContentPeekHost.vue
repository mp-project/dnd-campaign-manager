<script setup lang="ts">
/**
 * Shows the peeks of referenced content (`openContentPeek`), each over the one before; a page
 * change closes them, because what they were opened from is gone.
 */
import { watch } from "vue";
import { useRoute } from "vue-router";

import { closeAllContentPeeks, closeContentPeek, contentPeeks } from "@/core/content/contentPeek";
import { useAppI18n } from "@/core/i18n";
import { useSearchContentKinds, kindOfHit } from "@/core/search/entries";
import { useToast } from "@/core/ui/toast";

const route = useRoute();
const kinds = useSearchContentKinds();
const toast = useToast();
const { t } = useAppI18n();

watch(
  () => route.path,
  () => closeAllContentPeeks(),
);

const peekOf = (entry: (typeof contentPeeks)[number]) => kindOfHit(kinds, entry)?.peek;
</script>

<template>
  <template
    v-for="entry in contentPeeks"
    :key="entry.key"
  >
    <component
      :is="peekOf(entry)"
      v-if="peekOf(entry)"
      :model-value="true"
      :campaign-id="entry.campaignId"
      :asset-id="entry.assetId"
      :on-missing="() => toast.show(t('common.unavailable.UNAVAILABLE'), { tone: 'danger' })"
      @update:model-value="(open: boolean) => !open && closeContentPeek(entry.key)"
    />
  </template>
</template>
