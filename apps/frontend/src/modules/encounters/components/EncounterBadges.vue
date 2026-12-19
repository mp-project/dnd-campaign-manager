<script setup lang="ts">
/** Kind, state and difficulty (full view) of an encounter. Shared by its overview and the head of its editor. */
import Badge from "@/components/base/Badge.vue";
import { useAppI18n } from "@/core/i18n";

import type { Encounter } from "../api";
import { useEncounterFormat } from "../format";
import { ENCOUNTER_RATING_TONE, ENCOUNTER_TYPE_LOOK, stateLookOf } from "../model";

defineProps<{ entry: Encounter }>();
// i18n-dynamic: encounters.types.*
const { t } = useAppI18n();
const encounterFormat = useEncounterFormat();
</script>

<template>
  <Badge
    :tone="ENCOUNTER_TYPE_LOOK[entry.type].tone"
    :icon="ENCOUNTER_TYPE_LOOK[entry.type].icon"
  >
    {{ t(`encounters.types.${entry.type}`) }}
  </Badge>
  <Badge
    :tone="stateLookOf(entry).tone"
    :icon="stateLookOf(entry).icon"
  >
    {{ encounterFormat.state(entry) }}
  </Badge>
  <Badge
    v-if="entry.view === 'FULL' && entry.difficulty.difficulty"
    :tone="ENCOUNTER_RATING_TONE[entry.difficulty.difficulty]"
  >
    {{ encounterFormat.difficulty(entry.difficulty.method, entry.difficulty.difficulty) }}
  </Badge>
</template>
