<script setup lang="ts">
/**
 * Shows the peeks of referenced content (`openContentPeek`), each over the one before; a page
 * change closes them, because what they were opened from is gone.
 */
import { watch } from "vue";
import { useRoute } from "vue-router";

import { closeAllContentPeeks, closeContentPeek, contentPeeks, type PeekEntry } from "@/core/content/contentPeek";
import { useAppI18n } from "@/core/i18n";
import { useSearchContentKinds, kindOfHit } from "@/core/search/entries";
import { useToast } from "@/core/ui/toast";

import ContentPeekDialog from "./ContentPeekDialog.vue";

const route = useRoute();
const kinds = useSearchContentKinds();
const toast = useToast();
const { t } = useAppI18n();

watch(
  () => route.path,
  () => closeAllContentPeeks(),
);

const viewOf = (entry: PeekEntry) => kindOfHit(kinds, entry)?.view;
function missing(entry: PeekEntry): void {
  toast.show(t("common.unavailable.UNAVAILABLE"), { tone: "danger" });
  closeContentPeek(entry.key);
}
</script>

<template>
  <template
    v-for="entry in contentPeeks"
    :key="entry.key"
  >
    <ContentPeekDialog
      v-if="viewOf(entry)"
      :entry="entry"
      :view="viewOf(entry)!"
      @close="closeContentPeek(entry.key)"
      @missing="missing(entry)"
    />
  </template>
</template>
