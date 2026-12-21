<script setup lang="ts">
/** Kind, state and runs of a quest. Shared by its overview and the head of its editor. */
import Badge from "@/components/base/Badge.vue";
import { useAppI18n } from "@/core/i18n";

import type { Quest } from "../api";
import { useQuestFormat } from "../format";
import { QUEST_STATE_LOOK, QUEST_TYPE_TONE } from "../model";

defineProps<{ entry: Quest }>();
// i18n-dynamic: quests.types.*, quests.states.*
const { t } = useAppI18n();
const questFormat = useQuestFormat();
</script>

<template>
  <Badge :tone="QUEST_TYPE_TONE[entry.type]">
    {{ t(`quests.types.${entry.type}`) }}
  </Badge>
  <Badge
    :tone="QUEST_STATE_LOOK[entry.state].tone"
    :icon="QUEST_STATE_LOOK[entry.state].icon"
  >
    {{ t(`quests.states.${entry.state}`) }}
  </Badge>
  <Badge
    v-if="entry.repeatable"
    tone="outline"
    icon="ui-refresh"
  >
    {{ t("quests.dialog.repeatable") }} · {{ questFormat.run(entry) }}
  </Badge>
</template>
