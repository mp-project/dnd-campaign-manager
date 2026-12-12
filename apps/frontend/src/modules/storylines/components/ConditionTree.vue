<script setup lang="ts">
/**
 * A way's condition written out as a tree: each group under its heading ("Alle davon", "Eines
 * davon", "Nicht alle davon", "Keines davon") with its tests indented below, each test in words
 * ("Merker „Spur zum Leuchtturm“ gesetzt"). Used by the canvas's side panel and the storyline's
 * view.
 */
import { computed } from "vue";

import Icon from "@/components/base/Icon.vue";

import { type ConditionNames, type ConditionNode, conditionTree, type StorylineCondition, useConditionText } from "../conditions";

const props = defineProps<{
  /** The whole condition, or (inside the tree) one of its nodes. */
  condition?: StorylineCondition;
  node?: ConditionNode;
  names: ConditionNames;
}>();

const text = useConditionText(() => props.names);
const shown = computed<ConditionNode | null>(() => props.node ?? (props.condition ? conditionTree(props.condition) : null));
</script>

<template>
  <div
    v-if="shown?.kind === 'group'"
    class="flex flex-col gap-1"
  >
    <p class="text-sm font-semibold text-earth">
      {{ text.groupHeading(shown) }}
    </p>
    <ul class="ml-1.5 flex flex-col gap-1 border-l-2 border-earth/40 pl-3">
      <li
        v-for="(child, index) in shown.children"
        :key="index"
      >
        <ConditionTree
          :node="child"
          :names="names"
        />
      </li>
    </ul>
  </div>
  <p
    v-else-if="shown?.kind === 'test'"
    class="flex items-start gap-1.5 text-ink"
  >
    <Icon
      :name="shown.negated ? 'aktion-schliessen' : 'aktion-gesperrt'"
      :size="16"
      class="mt-0.5 shrink-0 text-earth"
    />
    <span>{{ text.lineOf(shown) }}</span>
  </p>
</template>
