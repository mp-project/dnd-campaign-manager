<script setup lang="ts">
/** Structure and state of a storyline. Shared by its overview and the head of its editor. */
import Badge from "@/components/base/Badge.vue";
import { useAppI18n } from "@/core/i18n";

import type { Storyline } from "../api";
import { STATE_LOOK, STRUCTURE_LOOK } from "../model";

defineProps<{ entry: Pick<Storyline, "structure" | "state"> }>();
// i18n-dynamic: storylines.structures.*, storylines.states.*
const { t } = useAppI18n();
</script>

<template>
  <Badge
    :tone="STRUCTURE_LOOK[entry.structure].tone"
    :icon="STRUCTURE_LOOK[entry.structure].icon"
  >
    {{ t(`storylines.structures.${entry.structure}`) }}
  </Badge>
  <Badge
    :tone="STATE_LOOK[entry.state].tone"
    :icon="STATE_LOOK[entry.state].icon"
  >
    {{ t(`storylines.states.${entry.state}`) }}
  </Badge>
</template>
