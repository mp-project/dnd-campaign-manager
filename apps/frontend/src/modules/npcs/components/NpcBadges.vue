<script setup lang="ts">
/** Role, attitude and fate of a person. Shared by its overview and the head of its editor. */
import Badge from "@/components/base/Badge.vue";
import { useAppI18n } from "@/core/i18n";

import type { Npc } from "../api";
import { NPC_ATTITUDE_LOOK, NPC_LIFE_STATUS_TONE, NPC_ROLE_LOOK } from "../model";

defineProps<{ entry: Npc }>();
// i18n-dynamic: npcs.roles.*, npcs.attitudes.*, npcs.lifeStatuses.*
const { t } = useAppI18n();
</script>

<template>
  <Badge :tone="NPC_ROLE_LOOK[entry.role].tone">
    {{ t(`npcs.roles.${entry.role}`) }}
  </Badge>
  <template v-if="entry.view === 'FULL'">
    <Badge
      :tone="NPC_ATTITUDE_LOOK[entry.attitude].tone"
      :icon="NPC_ATTITUDE_LOOK[entry.attitude].icon"
    >
      {{ t(`npcs.attitudes.${entry.attitude}`) }}
    </Badge>
    <Badge
      v-if="entry.lifeStatus !== 'ALIVE'"
      :tone="NPC_LIFE_STATUS_TONE[entry.lifeStatus]"
    >
      {{ t(`npcs.lifeStatuses.${entry.lifeStatus}`) }}
    </Badge>
  </template>
</template>
