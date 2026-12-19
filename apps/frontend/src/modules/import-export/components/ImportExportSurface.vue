<script setup lang="ts">
/** What the module keeps over every page: the notes on finished exports and imports, and the translation file dialog. */
import { defineAsyncComponent } from "vue";

import { translationFileRequest } from "../translationFileRequest";
import ReadyWatcher from "./ReadyWatcher.vue";

const TranslationFileDialog = defineAsyncComponent(() => import("./TranslationFileDialog.vue"));
</script>

<template>
  <ReadyWatcher />
  <TranslationFileDialog
    v-if="translationFileRequest"
    :request="translationFileRequest"
    @close="translationFileRequest = null"
  />
</template>
