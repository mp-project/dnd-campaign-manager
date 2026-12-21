<script setup lang="ts">
/**
 * A group of a condition in the editor: "Alle davon"/"Eines davon", "nicht", its tests and groups
 * (recursively), and buttons to add either. A group is offered below another only while the tree
 * stays within the API's depth.
 */
import { computed } from "vue";

import BaseButton from "@/components/base/BaseButton.vue";
import CheckBox from "@/components/base/CheckBox.vue";
import IconButton from "@/components/base/IconButton.vue";
import SegmentedControl from "@/components/base/SegmentedControl.vue";
import { useAppI18n } from "@/core/i18n";
import type { CampaignFlag } from "@/modules/campaign-state/api";

import type { StorylineSectionSummary } from "../../api";
import { blankGroup, blankTest, CONDITION_LIMITS, type EditGroup, type EditTest } from "../../conditionEditing";
import ConditionTestEditor from "./ConditionTestEditor.vue";
import type { ConditionPurpose } from "./purpose";

const group = defineModel<EditGroup>("group", { required: true });
const props = defineProps<{
  campaignId: string;
  sections: readonly StorylineSectionSummary[];
  flags: readonly Pick<CampaignFlag, "id" | "name">[];
  errors: ReadonlyMap<string, string>;
  /** Levels below the root group (the root 0). */
  level: number;
  /** Its number within the group above; absent for the root. */
  n?: number;
  purpose: ConditionPurpose;
}>();
const emit = defineEmits<{ remove: []; "create-flag": [test: EditTest] }>();

const { t } = useAppI18n();
const isRoot = computed(() => props.level === 0);
const error = computed(() => {
  const key = props.errors.get(group.value.id);
  // i18n-dynamic: storylines.conditionEditor.errors.*
  return key ? t(`storylines.conditionEditor.errors.${key}` as never) : "";
});
const modeOptions = computed(() => [
  { value: "ALL" as const, label: t("storylines.conditionEditor.modes.ALL") },
  { value: "ANY" as const, label: t("storylines.conditionEditor.modes.ANY") },
]);
/** A group inside this one (plus its test) must stay within the depth: root group, groups, test. */
const mayNest = computed(() => props.level + 2 < CONDITION_LIMITS.depth);
const full = computed(() => group.value.children.length >= CONDITION_LIMITS.group);

function remove(id: string): void {
  group.value.children = group.value.children.filter((child) => child.id !== id);
}
</script>

<template>
  <div
    class="flex flex-col gap-3"
    :class="!isRoot && 'rounded-control border-l-4 border-earth/50 bg-parchment/60 py-2 pr-2 pl-3'"
  >
    <div class="flex flex-wrap items-center gap-x-4 gap-y-2">
      <p
        v-if="!isRoot"
        class="text-sm font-semibold text-earth"
      >
        {{ t("storylines.conditionEditor.groupLabel") }}
      </p>
      <SegmentedControl
        v-model="group.mode"
        :options="modeOptions"
        :label="t('storylines.conditionEditor.mode')"
        class="min-w-0"
      />
      <CheckBox
        v-model="group.negated"
        :label="t('storylines.conditionEditor.negateGroup')"
      />
      <IconButton
        v-if="!isRoot"
        icon="aktion-loeschen"
        size="sm"
        class="ml-auto"
        :label="t('storylines.conditionEditor.removeGroup', { n: n ?? 1 })"
        @click="emit('remove')"
      />
    </div>
    <!-- i18n-dynamic: storylines.conditionEditor.purposes.* -->
    <p class="meta">
      {{ t(`storylines.conditionEditor.purposes.${purpose}.modeHint.${group.negated ? "NOT_" : ""}${group.mode}`) }}
    </p>
    <p
      v-if="error"
      class="text-danger"
      role="alert"
    >
      {{ error }}
    </p>
    <p
      v-if="isRoot && !group.children.length"
      class="text-ink-2"
    >
      <!-- i18n-dynamic: storylines.conditionEditor.purposes.* -->
      {{ t(`storylines.conditionEditor.purposes.${purpose}.empty`) }}
    </p>
    <template
      v-for="(child, index) in group.children"
      :key="child.id"
    >
      <ConditionGroupEditor
        v-if="child.kind === 'group'"
        :group="child"
        :campaign-id="campaignId"
        :sections="sections"
        :flags="flags"
        :errors="errors"
        :level="level + 1"
        :n="index + 1"
        :purpose="purpose"
        @remove="remove(child.id)"
        @create-flag="emit('create-flag', $event)"
      />
      <ConditionTestEditor
        v-else
        :test="child"
        :campaign-id="campaignId"
        :sections="sections"
        :flags="flags"
        :errors="errors"
        :n="index + 1"
        @remove="remove(child.id)"
        @create-flag="emit('create-flag', child)"
      />
    </template>
    <div class="flex flex-wrap gap-2">
      <BaseButton
        icon="aktion-hinzufuegen"
        size="sm"
        :disabled="full"
        @click="group.children = [...group.children, blankTest()]"
      >
        {{ t("storylines.conditionEditor.addTest") }}
      </BaseButton>
      <BaseButton
        v-if="mayNest"
        icon="orig-ebenen"
        size="sm"
        :disabled="full"
        @click="group.children = [...group.children, blankGroup(group.mode === 'ALL' ? 'ANY' : 'ALL', [blankTest()])]"
      >
        {{ t("storylines.conditionEditor.addGroup") }}
      </BaseButton>
    </div>
  </div>
</template>
