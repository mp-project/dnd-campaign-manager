<script setup lang="ts">
/**
 * Holds the feature editor of the signed-in shells (`openFeatureEditor`); a page change closes it
 * (its drawer asked about unsaved input before the page could change).
 */
import { defineAsyncComponent, watch } from "vue";
import { useRoute } from "vue-router";

import { closeFeatureEditor, featureEditorTarget } from "../editor";

const FeatureEditorDrawer = defineAsyncComponent(() => import("./FeatureEditorDrawer.vue"));
const route = useRoute();

watch(
  () => route.path,
  () => closeFeatureEditor(),
);
</script>

<template>
  <FeatureEditorDrawer
    v-if="featureEditorTarget"
    :key="`${featureEditorTarget.campaignId}:${featureEditorTarget.featureId}`"
    :campaign-id="featureEditorTarget.campaignId"
    :feature-id="featureEditorTarget.featureId"
    @close="closeFeatureEditor"
  />
</template>
