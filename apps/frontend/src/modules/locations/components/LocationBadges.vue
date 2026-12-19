<script setup lang="ts">
/** How one gets into a place and what state it is in. Shared by its overview and the head of its editor. */
import Badge from "@/components/base/Badge.vue";
import { useAppI18n } from "@/core/i18n";

import type { Location } from "../api";
import { LOCATION_ACCESSIBILITY_LOOK, LOCATION_CONDITION_TONE } from "../model";

defineProps<{ entry: Location }>();
// i18n-dynamic: locations.accessibility.*, locations.conditions.*
const { t } = useAppI18n();
</script>

<template>
  <Badge
    :tone="LOCATION_ACCESSIBILITY_LOOK[entry.accessibility].tone"
    :icon="LOCATION_ACCESSIBILITY_LOOK[entry.accessibility].icon"
  >
    {{ t(`locations.accessibility.${entry.accessibility}`) }}
  </Badge>
  <Badge
    v-if="entry.condition !== 'INTACT'"
    :tone="LOCATION_CONDITION_TONE[entry.condition]"
  >
    {{ t(`locations.conditions.${entry.condition}`) }}
  </Badge>
</template>
