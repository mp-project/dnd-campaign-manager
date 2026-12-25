<script setup lang="ts">
/**
 * What the module keeps over every page: the notes on finished exports and imports, the translation
 * file dialog and the dialog choosing single pieces of the official content.
 */
import { defineAsyncComponent } from "vue";

import { officialPickRequest } from "../officialPickRequest";
import { translationFileRequest } from "../translationFileRequest";
import ReadyWatcher from "./ReadyWatcher.vue";

const TranslationFileDialog = defineAsyncComponent(() => import("./TranslationFileDialog.vue"));
const OfficialPickDialog = defineAsyncComponent(() => import("./OfficialPickDialog.vue"));
</script>

<template>
  <ReadyWatcher />
  <TranslationFileDialog
    v-if="translationFileRequest"
    :request="translationFileRequest"
    @close="translationFileRequest = null"
  />
  <OfficialPickDialog
    v-if="officialPickRequest"
    :request="officialPickRequest"
    @close="officialPickRequest = null"
  />
</template>
