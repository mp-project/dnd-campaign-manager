<script setup lang="ts">
/** The overview of the templates (`/vorlagen`, `/en/templates`). */
import { computed } from "vue";

import GuideHub from "../components/GuideHub.vue";
import { useGuideLinks } from "../guidePages";

const { templateLinks } = useGuideLinks();
const cards = computed(() => templateLinks());
</script>

<template>
  <GuideHub
    area="templates"
    texts="guides.templatesHub"
    :cards="cards"
  />
</template>
