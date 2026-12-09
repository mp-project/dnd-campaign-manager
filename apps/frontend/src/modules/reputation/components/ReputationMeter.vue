<script setup lang="ts">
/**
 * Points on the scale from −100 to +100: a bar growing from the middle (0) to the points, the
 * points written out with their sign and the tier. The bar only repeats what they say.
 */
import { computed } from "vue";

import type { ReputationTier } from "../api";
import { REPUTATION_MAX } from "../model";
import { useReputationPoints } from "../points";
import ReputationTierBadge from "./ReputationTierBadge.vue";

const props = defineProps<{ points: number; tier: ReputationTier; large?: boolean }>();
const pointsText = useReputationPoints();

/** Share of each half the bar covers, from the middle outwards. */
const reach = computed(() => `${(Math.abs(props.points) / REPUTATION_MAX) * 50}%`);
</script>

<template>
  <div
    class="flex min-w-0 flex-col gap-1"
    :class="large ? 'gap-2' : ''"
  >
    <div class="flex flex-wrap items-center gap-x-2 gap-y-1">
      <span
        class="font-semibold tabular-nums text-ink"
        :class="large ? 'text-[1.5rem]' : 'text-[1rem]'"
      >{{ pointsText(points) }}</span>
      <ReputationTierBadge :tier="tier" />
    </div>
    <div
      class="reputation-scale relative w-full overflow-hidden rounded-full bg-parchment-sunk"
      :class="large ? 'h-2.5' : 'h-1.5'"
      aria-hidden="true"
    >
      <span class="absolute inset-y-0 left-1/2 w-px bg-line-strong" />
      <span
        class="absolute inset-y-0"
        :class="[points < 0 ? 'right-1/2 rounded-l-full' : 'left-1/2 rounded-r-full', `tier-${tier}`]"
        :style="{ width: reach }"
      />
    </div>
  </div>
</template>

<style scoped>
.tier-HOSTILE { background: var(--color-danger); }
.tier-SUSPICIOUS { background: var(--color-warn); }
.tier-NEUTRAL { background: var(--color-neutral-ink); }
.tier-RESPECTED { background: var(--color-ok); }
.tier-ALLIED { background: var(--color-gold); }
</style>
