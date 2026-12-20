<script setup lang="ts">
/** The side scenes of the storyline with whether they are possible right now, those possible first; each opens and can be played. */
import { computed } from "vue";

import Badge from "@/components/base/Badge.vue";
import BaseButton from "@/components/base/BaseButton.vue";
import type { IconName } from "@/components/base/iconNames";
import type { BadgeTone } from "@/components/base/types";
import ReferenceName from "@/components/content/ReferenceName.vue";
import { useContentOpener } from "@/core/content/contentOpener";
import { useAppI18n } from "@/core/i18n";
import type { Storyline } from "@/modules/storylines/api";

import type { ConditionCheck, TableScene } from "../api";

const props = defineProps<{ storyline: Pick<Storyline, "sections">; sideScenes: TableScene["sideScenes"]; currentId: string; busy: boolean }>();
const emit = defineEmits<{ go: [sectionId: string] }>();

// i18n-dynamic: game-table.side.results.*
const { t } = useAppI18n();
const opener = useContentOpener();

const LOOK: Record<ConditionCheck["result"], { tone: BadgeTone; icon: IconName; order: number }> = {
  MET: { tone: "ok", icon: "ui-check", order: 0 },
  UNKNOWN: { tone: "warn", icon: "ui-info", order: 1 },
  UNMET: { tone: "neutral", icon: "ui-lock", order: 2 },
};

const entries = computed(() =>
  props.sideScenes
    .flatMap((side) => {
      const section = props.storyline.sections.find((entry) => entry.id === side.sectionId);
      if (!section || section.status === "ARCHIVED" || section.id === props.currentId) return [];
      return [{ ...side, section, over: side.visits > 0 && !section.repeatable }];
    })
    .sort((a, b) => Number(a.over) - Number(b.over) || LOOK[a.check.result].order - LOOK[b.check.result].order || a.section.name.localeCompare(b.section.name)),
);
const openerOf = (assetId: string) => {
  const asset = { id: assetId, assetType: "STORYLINE_SECTION" };
  return opener.canOpen(asset) ? () => opener.open(asset) : null;
};
</script>

<template>
  <section
    v-if="entries.length"
    class="grid gap-2"
    aria-labelledby="table-side"
  >
    <h2
      id="table-side"
      class="label"
    >
      {{ t("game-table.side.title") }}
    </h2>
    <ul class="grid gap-2 @2xl:grid-cols-2">
      <li
        v-for="entry in entries"
        :key="entry.sectionId"
        class="flex flex-wrap items-center gap-x-3 gap-y-2 rounded-control border border-line bg-parchment-card p-3"
      >
        <div class="grid min-w-0 flex-1 basis-40 justify-items-start gap-1">
          <span class="font-semibold text-heading">
            <ReferenceName
              :name="entry.section.name"
              :open="openerOf(entry.section.assetId)"
            />
          </span>
          <Badge
            v-if="entry.over"
            icon="ui-check"
          >
            {{ t("game-table.side.played") }}
          </Badge>
          <Badge
            v-else
            :tone="LOOK[entry.check.result].tone"
            :icon="LOOK[entry.check.result].icon"
          >
            {{ t(`game-table.side.results.${entry.check.result}`) }}
          </Badge>
          <span
            v-if="entry.section.repeatable && entry.visits"
            class="meta"
          >{{ t("game-table.side.visits", entry.visits, { count: entry.visits }) }}</span>
        </div>
        <BaseButton
          size="sm"
          icon="ui-play"
          :disabled="busy"
          @click="emit('go', entry.sectionId)"
        >
          {{ t("game-table.side.play") }}
        </BaseButton>
      </li>
    </ul>
  </section>
</template>
