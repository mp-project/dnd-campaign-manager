<script setup lang="ts">
/**
 * Shows the peeks of referenced content (`openContentPeek`), each over the one before, or in one
 * window beside the page where it has a place for them (`useContentPeekPlace`); a page
 * change closes them, because what they were opened from is gone.
 */
import { computed, watch } from "vue";
import { useRoute } from "vue-router";

import { closeAllContentPeeks, closeContentPeek, contentPeekPlace, contentPeeks, type PeekEntry } from "@/core/content/contentPeek";
import { useAppI18n } from "@/core/i18n";
import { useSearchContentKinds, kindOfHit } from "@/core/search/entries";
import { useToast } from "@/core/ui/toast";

import ContentPeekDialog from "./ContentPeekDialog.vue";
import ContentPeekWindow from "./ContentPeekWindow.vue";

const route = useRoute();
const kinds = useSearchContentKinds();
const toast = useToast();
const { t } = useAppI18n();

watch(
  () => route.path,
  () => closeAllContentPeeks(),
);

/** Without its place (the page turned to its phone view) what was beside it goes on as dialogs. */
const inWindow = (entry: PeekEntry) => entry.beside && !!contentPeekPlace.value;
const beside = computed(() => contentPeeks.filter(inWindow));
const current = computed(() => beside.value.at(-1));
const over = computed(() => contentPeeks.filter((entry) => !inWindow(entry)));

const viewOf = (entry: PeekEntry) => kindOfHit(kinds, entry)?.view;
function missing(entry: PeekEntry): void {
  toast.show(t("common.unavailable.UNAVAILABLE"), { tone: "danger" });
  closeContentPeek(entry.key);
}
</script>

<template>
  <template
    v-for="entry in over"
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
  <Teleport
    v-if="contentPeekPlace"
    :to="contentPeekPlace"
  >
    <Transition
      name="peek-window"
      appear
    >
      <ContentPeekWindow
        v-if="current && viewOf(current)"
        :entry="current"
        :view="viewOf(current)!"
        :nested="beside.length > 1"
        @back="closeContentPeek(current.key)"
        @close="closeContentPeek(beside[0]!.key)"
        @missing="missing(current)"
      />
    </Transition>
  </Teleport>
</template>
