<script setup lang="ts">
/** What kind of monster it is: creature type, challenge rating, the players' knowledge (full view). Shared by its overview and the head of its editor. */
import { computed } from "vue";

import Badge from "@/components/base/Badge.vue";
import { useAppI18n } from "@/core/i18n";
import { useRuleLabels } from "@/core/rules/ruleLabels";

import type { Monster } from "../api";
import { CREATURE_TYPE_TONE, MONSTER_KNOWLEDGE_TONE } from "../model";

const props = defineProps<{ entry: Monster }>();
// i18n-dynamic: monsters.knowledge.*
const { t } = useAppI18n();
const rules = useRuleLabels();
const creatureType = computed(() => (props.entry.view === "FULL" ? props.entry.statBlock.creatureType : props.entry.creatureType));
</script>

<template>
  <Badge :tone="CREATURE_TYPE_TONE[creatureType] ?? 'neutral'">
    {{ rules.creatureType(creatureType) }}
  </Badge>
  <Badge
    v-if="entry.challengeRating !== null"
    tone="burgundy"
  >
    {{ t("monsters.dialog.challengeBadge", { rating: entry.challengeRating }) }}
  </Badge>
  <Badge
    v-if="entry.view === 'FULL'"
    :tone="MONSTER_KNOWLEDGE_TONE[entry.knowledge]"
    icon="ui-eye"
  >
    {{ t("monsters.dialog.knowledgeBadge", { level: t(`monsters.knowledge.${entry.knowledge}`) }) }}
  </Badge>
</template>
