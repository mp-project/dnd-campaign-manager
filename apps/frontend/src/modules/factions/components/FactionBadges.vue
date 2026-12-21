<script setup lang="ts">
/** Kind and state of a faction. Shared by its overview and the head of its editor. */
import Badge from "@/components/base/Badge.vue";
import { useAppI18n } from "@/core/i18n";

import type { Faction } from "../api";
import { FACTION_STATE_TONE, FACTION_TYPE_TONE } from "../model";

defineProps<{ entry: Faction }>();
// i18n-dynamic: factions.types.*, factions.states.*
const { t } = useAppI18n();
</script>

<template>
  <Badge :tone="FACTION_TYPE_TONE[entry.type]">
    {{ t(`factions.types.${entry.type}`) }}
  </Badge>
  <template v-if="entry.view === 'FULL'">
    <Badge
      v-if="entry.state !== 'ACTIVE'"
      :tone="FACTION_STATE_TONE[entry.state]"
    >
      {{ t(`factions.states.${entry.state}`) }}
    </Badge>
  </template>
</template>
