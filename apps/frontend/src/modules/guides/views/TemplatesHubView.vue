<script setup lang="ts">
/** The overview of the templates (`/vorlagen`, `/en/templates`). */
import { computed } from "vue";

import GuideHub from "../components/GuideHub.vue";
import { useGuideLinks } from "../guidePages";

const { toolLinks, templateLinks, articleLinks } = useGuideLinks();
const cards = computed(() => templateLinks());
const others = computed(() => [
  { area: "articles" as const, links: articleLinks() },
  { area: "tools" as const, links: toolLinks() },
]);
</script>

<template>
  <GuideHub
    area="templates"
    texts="guides.templatesHub"
    :cards="cards"
    :others="others"
  />
</template>
