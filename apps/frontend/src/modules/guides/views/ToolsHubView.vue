<script setup lang="ts">
/** The overview of the tools (`/werkzeuge`, `/en/tools`). */
import { computed } from "vue";

import GuideHub from "../components/GuideHub.vue";
import { useGuideLinks } from "../guidePages";

const { toolLinks, templateLinks, articleLinks } = useGuideLinks();
const cards = computed(() => toolLinks());
const others = computed(() => [
  { area: "articles" as const, links: articleLinks() },
  { area: "templates" as const, links: templateLinks() },
]);
</script>

<template>
  <GuideHub
    area="tools"
    texts="guides.hub"
    :cards="cards"
    :others="others"
  />
</template>
