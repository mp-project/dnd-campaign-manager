<script setup lang="ts">
/**
 * The seasonal decoration of one place (`spot`), when a season shows (`useSeason`); nothing
 * otherwise. Its pieces load only then. The host positions itself; the pieces never take clicks.
 */
import { computed } from "vue";

import { type DecorSpot, SEASON_DECOR } from "./decor";
import { useSeason } from "./season";

const props = defineProps<{ spot: DecorSpot }>();

const season = useSeason();
const decor = computed(() => (season.value ? SEASON_DECOR[season.value][props.spot] : undefined));
</script>

<template>
  <component
    :is="decor.component"
    v-if="decor"
    v-bind="decor.props"
  />
</template>
