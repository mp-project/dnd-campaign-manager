<script setup lang="ts">
/**
 * "Wie geht es weiter?": the ways out of the current scene with their checked conditions. Before an
 * outcome is noted they stand under the outcome they follow, and going one notes it. A way whose
 * condition isn't met can be taken all the same: the game master decides.
 */
import { computed } from "vue";

import Badge from "@/components/base/Badge.vue";
import BaseButton from "@/components/base/BaseButton.vue";
import ReferenceName from "@/components/content/ReferenceName.vue";
import { useContentOpener } from "@/core/content/contentOpener";
import { useAppI18n } from "@/core/i18n";
import type { StorylineSection } from "@/modules/storylines/api";
import type { ConditionNames } from "@/modules/storylines/conditions";

import type { TableScene } from "../api";
import { wayGroups } from "../model";
import ConditionReasons from "./ConditionReasons.vue";

const props = defineProps<{
  section: StorylineSection;
  checks: TableScene["ways"];
  outcomeKey: string | null;
  names: ConditionNames | null;
  busy: boolean;
}>();
const emit = defineEmits<{ go: [sectionId: string, outcomeKey: string | null] }>();

const { t } = useAppI18n();
const opener = useContentOpener();
const links = computed(() => props.section.connections.outgoing.filter((link) => link.status !== "ARCHIVED"));
const groups = computed(() => wayGroups(links.value, props.checks, props.section.outcomes, props.outcomeKey));

const openerOf = (assetId: string) => {
  const asset = { id: assetId, assetType: "STORYLINE_SECTION" };
  return opener.canOpen(asset) ? () => opener.open(asset) : null;
};
</script>

<template>
  <div class="grid gap-3">
    <p
      v-if="!groups.length"
      class="text-ink-2"
    >
      {{ links.length ? t("game-table.ways.noneAtOutcome") : t("game-table.ways.none") }}
    </p>
    <div
      v-for="group in groups"
      :key="group.outcomeKey ?? '*'"
      class="grid gap-2"
    >
      <p
        v-if="outcomeKey === null && section.outcomes.length"
        class="flow-head text-[0.9375rem] font-semibold text-ink-2"
      >
        {{ group.label ? t("storylines.dialog.atOutcome", { label: group.label }) : t("storylines.dialog.anyOutcome") }}
      </p>
      <ul class="grid gap-2">
        <li
          v-for="{ link, check } in group.ways"
          :key="link.key"
          class="flex flex-wrap items-center gap-x-4 gap-y-2 rounded-control border bg-parchment-card p-3"
          :class="check?.result === 'UNMET' ? 'border-line' : 'border-gold'"
        >
          <div class="grid min-w-0 flex-1 basis-56 gap-1">
            <p class="flex flex-wrap items-center gap-2 font-semibold text-heading">
              <ReferenceName
                :name="link.name"
                :open="openerOf(link.assetId)"
              />
              <Badge
                v-if="link.kind === 'END'"
                tone="gold"
                icon="ui-flag"
              >
                {{ t("storylines.kinds.END") }}
              </Badge>
            </p>
            <p
              v-if="link.note"
              class="text-[0.9375rem] text-ink-2"
            >
              {{ link.note }}
            </p>
            <ConditionReasons
              v-if="link.condition && check && names"
              :condition="link.condition"
              :check="check"
              :names="names"
            />
          </div>
          <BaseButton
            size="md"
            :variant="outcomeKey !== null && group.ways.length === 1 && check?.result !== 'UNMET' ? 'primary' : 'secondary'"
            icon="aktion-weiter"
            :disabled="busy"
            @click="emit('go', link.sectionId, outcomeKey ?? group.outcomeKey)"
          >
            {{ check?.result === "UNMET" ? t("game-table.ways.goAnyway") : t("game-table.ways.go") }}
          </BaseButton>
        </li>
      </ul>
    </div>
  </div>
</template>
