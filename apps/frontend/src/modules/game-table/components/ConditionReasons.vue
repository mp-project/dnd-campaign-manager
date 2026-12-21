<script setup lang="ts">
/** A condition of a variant or way in words, each test with how it stands right now ("gerade: Angenommen"). */
import { computed } from "vue";

import Icon from "@/components/base/Icon.vue";
import type { IconName } from "@/components/base/iconNames";
import { useAppI18n } from "@/core/i18n";
import { type ConditionNames, type StorylineCondition, useConditionText } from "@/modules/storylines/conditions";

import type { ConditionCheck } from "../api";
import { type CheckedLine, checkedLines } from "../model";

const props = defineProps<{ condition: StorylineCondition; check: ConditionCheck; names: ConditionNames }>();

// i18n-dynamic: game-table.check.*
const { t } = useAppI18n();
const text = useConditionText(() => props.names);
const lines = computed(() => checkedLines(props.condition, props.check));

const LOOK: Record<ConditionCheck["result"], { icon: IconName; tone: string }> = {
  MET: { icon: "ui-check-circle", tone: "text-ok" },
  UNMET: { icon: "ui-minus", tone: "text-danger" },
  UNKNOWN: { icon: "ui-info", tone: "text-warn" },
};

function actualOf({ node, actual }: CheckedLine): string | null {
  if (actual === null || node.kind !== "test") return null;
  // i18n-dynamic: quests.states.*, reputation.tiers.*
  const value = node.test.type === "QUEST_STATE" ? t(`quests.states.${actual}` as never) : t(`reputation.tiers.${actual}` as never);
  return t("game-table.check.actual", { value });
}
</script>

<template>
  <ul class="grid gap-0.5 text-[0.875rem]">
    <li
      v-for="(line, index) in lines"
      :key="index"
      class="flex items-start gap-1.5"
      :style="{ marginInlineStart: `${line.depth * 0.875}rem` }"
    >
      <span
        v-if="line.node.kind === 'group'"
        class="text-ink-2"
      >{{ text.groupHeading(line.node) }}</span>
      <template v-else-if="line.result">
        <Icon
          :name="LOOK[line.result].icon"
          :size="16"
          class="mt-0.5 shrink-0"
          :class="LOOK[line.result].tone"
        />
        <span class="sr-only">{{ t(`game-table.check.${line.result}`) }}</span>
        <span>{{ text.lineOf(line.node) }}<span
          v-if="actualOf(line)"
          class="text-ink-2"
        > · {{ actualOf(line) }}</span></span>
      </template>
    </li>
  </ul>
</template>
