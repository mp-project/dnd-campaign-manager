<script setup lang="ts">
/** The overview of the guides for game masters (`/anleitungen`, `/en/guides`). */
import { computed } from "vue";

import { articlePreview } from "../articles/articles";
import GuideHub from "../components/GuideHub.vue";
import { useGuideLinks } from "../guidePages";

const { articleLinks, templateLinks, toolLinks } = useGuideLinks();
const cards = computed(() => articleLinks());
const others = computed(() => [
  { area: "templates" as const, links: templateLinks(["campaign", "sessionZero", "npc"]) },
  { area: "tools" as const, links: toolLinks(["encounter", "names", "pointBuy"]) },
]);
</script>

<template>
  <GuideHub
    area="articles"
    texts="guides.articlesHub"
    :cards="cards"
    :others="others"
    numbered
    :preview="articlePreview('anleitungen-titel')"
  />
</template>
