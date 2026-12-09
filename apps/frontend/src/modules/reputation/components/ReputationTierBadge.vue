<script setup lang="ts">
/** The tier a subject stands at with the group, as a badge with its sign (never colour alone). */
import { computed } from "vue";

import Badge from "@/components/base/Badge.vue";
import { useAppI18n } from "@/core/i18n";

import type { ReputationTier } from "../api";
import { REPUTATION_TIERS } from "../model";

const props = defineProps<{ tier: ReputationTier }>();
const { t } = useAppI18n();
const shown = computed(() => REPUTATION_TIERS.find(({ tier }) => tier === props.tier) ?? REPUTATION_TIERS[2]!);
</script>

<template>
  <!-- i18n-dynamic: reputation.tiers.* -->
  <Badge
    :tone="shown.tone"
    :icon="shown.icon"
  >
    {{ t(`reputation.tiers.${shown.tier}`) }}
  </Badge>
</template>
