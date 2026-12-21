<script setup lang="ts">
/** What a whole campaign holds at a glance: challenge and levels, quests by kind, encounters, the plot's size. */
import { computed } from "vue";

import StatTile from "@/components/data/StatTile.vue";
import { useAppI18n } from "@/core/i18n";
import { useFormat } from "@/core/i18n/format";

import type { PackageOverview } from "../api";

const props = defineProps<{ overview: PackageOverview }>();

// i18n-dynamic: quests.types.*
const { t } = useAppI18n();
const format = useFormat();

const tiles = computed(() => {
  const { challenge, levels, quests, encounters, storylines, acts, scenes, endings } = props.overview;
  const questKinds = Object.entries(quests).sort(([left], [right]) => left.localeCompare(right));
  const list: { label: string; value: string; hint?: string }[] = [];

  if (challenge) {
    list.push({
      label: t("marketplace.overview.challenge"),
      value: challenge.min === challenge.max
        ? t("marketplace.overview.challengeOne", { min: challenge.min })
        : t("marketplace.overview.challengeRange", { min: challenge.min, max: challenge.max }),
    });
  }
  if (levels) {
    list.push({
      label: t("marketplace.overview.levels"),
      value: levels.min === levels.max ? String(levels.min) : t("marketplace.overview.levelRange", { min: levels.min, max: levels.max }),
    });
  }
  if (questKinds.length) {
    list.push({
      label: t("marketplace.overview.quests"),
      value: format.number(questKinds.reduce((sum, [, count]) => sum + count, 0)),
      hint: questKinds.map(([kind, count]) => t("marketplace.factValues.labelled", { label: `${t(`quests.types.${kind}` as never)}:`, value: format.number(count) })).join(" · "),
    });
  }
  if (encounters) list.push({ label: t("marketplace.overview.encounters"), value: format.number(encounters) });
  if (storylines) {
    list.push({
      label: t("marketplace.overview.plot"),
      value: format.number(scenes + endings),
      hint: t("marketplace.overview.plotValue", { storylines, acts, scenes, endings }),
    });
  }
  return list;
});
</script>

<template>
  <section v-if="tiles.length">
    <h3 class="section-title mb-2">
      {{ t("marketplace.overview.title") }}
    </h3>
    <div class="grid grid-cols-2 gap-2 sm:grid-cols-3">
      <StatTile
        v-for="tile in tiles"
        :key="tile.label"
        :label="tile.label"
        :value="tile.value"
        :hint="tile.hint"
        class="rounded-card border border-line bg-parchment-card"
      />
    </div>
  </section>
</template>
