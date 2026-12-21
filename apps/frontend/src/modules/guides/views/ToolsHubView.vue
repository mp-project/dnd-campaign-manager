<script setup lang="ts">
/** The overview of the tools (`/werkzeuge`, `/en/tools`). */
import { computed } from "vue";

import GuideHub from "../components/GuideHub.vue";
import { useGuideLinks } from "../guidePages";

const { toolLinks, templateLinks } = useGuideLinks();
const cards = computed(() => toolLinks());
const templates = computed(() => templateLinks());
</script>

<template>
  <GuideHub
    area="tools"
    texts="guides.hub"
    :cards="cards"
    :other="templates"
  />
</template>
