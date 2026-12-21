<script setup lang="ts">
/** The overview of the tools (`/werkzeuge`, `/en/tools`). */
import { computed } from "vue";

import GuideHub from "../components/GuideHub.vue";
import { useGuideLinks } from "../guidePages";

const { toolLinks } = useGuideLinks();
const cards = computed(() => toolLinks());
</script>

<template>
  <GuideHub
    area="tools"
    texts="guides.hub"
    :cards="cards"
  />
</template>
