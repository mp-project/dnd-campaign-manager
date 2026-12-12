<script setup lang="ts">
/**
 * One test of a condition in the editor: its kind, "nicht" and the fields of the kind (a scene of
 * the storyline with its outcomes, a story flag with "Neuer Merker", a quest with states, a faction,
 * person or place with the least tier). Changes the row in place.
 */
import { computed } from "vue";

import BaseButton from "@/components/base/BaseButton.vue";
import CheckBox from "@/components/base/CheckBox.vue";
import FormField from "@/components/base/FormField.vue";
import IconButton from "@/components/base/IconButton.vue";
import SelectInput from "@/components/base/SelectInput.vue";
import { useAppI18n } from "@/core/i18n";
import type { SearchAssetType } from "@/core/search/useSearch";
import type { CampaignFlag } from "@/modules/campaign-state/api";
import ContentReferenceInput from "@/modules/search/components/ContentReferenceInput.vue";

import type { StorylineSectionSummary } from "../../api";
import { CONDITION_TYPES, type ConditionType, type EditTest, QUEST_STATES, REPUTATION_TIERS } from "../../conditionEditing";

const test = defineModel<EditTest>("test", { required: true });
const props = defineProps<{
  campaignId: string;
  sections: readonly StorylineSectionSummary[];
  flags: readonly Pick<CampaignFlag, "id" | "name">[];
  errors: ReadonlyMap<string, string>;
  /** Its number within the group, for labels. */
  n: number;
}>();
const emit = defineEmits<{ remove: []; "create-flag": [] }>();

const SUBJECT_TYPES: readonly SearchAssetType[] = ["FACTION", "NPC", "LOCATION"];

const { t } = useAppI18n();
const error = (field: string) => {
  const key = props.errors.get(`${test.value.id}.${field}`);
  // i18n-dynamic: storylines.conditionEditor.errors.*
  return key ? t(`storylines.conditionEditor.errors.${key}` as never) : "";
};

// i18n-dynamic: storylines.conditionEditor.types.*
const typeOptions = computed(() => CONDITION_TYPES.map((type) => ({ value: type, label: t(`storylines.conditionEditor.types.${type}` as never) })));

const active = computed(() => props.sections.filter((section) => section.status !== "ARCHIVED"));
const sceneOptions = computed(() => {
  const shown = test.value.type === "OUTCOME" ? active.value.filter((section) => section.outcomes.length > 0) : active.value;
  return [
    { value: "", label: t("storylines.editor.chooseScene") },
    ...shown.map((section) => ({ value: section.id, label: section.name })).sort((left, right) => left.label.localeCompare(right.label)),
  ];
});
const outcomes = computed(() => active.value.find((section) => section.id === test.value.sectionId)?.outcomes ?? []);

const flagOptions = computed(() => [
  { value: "", label: t("storylines.conditionEditor.chooseFlag") },
  ...[...props.flags].sort((left, right) => left.name.localeCompare(right.name)).map((flag) => ({ value: flag.id, label: flag.name })),
]);
// i18n-dynamic: reputation.tiers.*
const tierOptions = computed(() => REPUTATION_TIERS.map((tier) => ({ value: tier, label: t(`reputation.tiers.${tier}`) })));
// i18n-dynamic: quests.states.*
const stateLabel = (state: (typeof QUEST_STATES)[number]) => t(`quests.states.${state}`);

function chooseScene(value: string): void {
  if (test.value.sectionId === (value || null)) return;
  test.value.sectionId = value || null;
  test.value.outcomeKeys = [];
}
function toggle<T extends string>(list: T[], value: T, on: boolean, order: readonly T[]): T[] {
  const next = on ? [...list, value] : list.filter((entry) => entry !== value);
  // Kept in a fixed order, so ticking back compares equal.
  return order.filter((entry) => next.includes(entry));
}
</script>

<template>
  <div class="card-sunk flex flex-col gap-3 p-3">
    <div class="flex items-start gap-2">
      <FormField
        v-slot="f"
        :label="t('storylines.conditionEditor.test', { n })"
        class="min-w-0 flex-1"
      >
        <SelectInput
          :id="f.id"
          :model-value="test.type"
          :options="typeOptions"
          @update:model-value="test.type = ($event || 'FLAG') as ConditionType"
        />
      </FormField>
      <IconButton
        icon="aktion-loeschen"
        size="sm"
        class="mt-7"
        :label="t('storylines.conditionEditor.removeTest', { n })"
        @click="emit('remove')"
      />
    </div>

    <template v-if="test.type === 'OUTCOME' || test.type === 'SECTION_PLAYED'">
      <FormField
        v-slot="f"
        :label="t('storylines.conditionEditor.scene')"
        required
        :error="error('section')"
      >
        <SelectInput
          :id="f.id"
          :model-value="test.sectionId ?? ''"
          :options="sceneOptions"
          :invalid="f.invalid"
          :aria-describedby="f.describedby"
          @update:model-value="chooseScene(String($event ?? ''))"
        />
      </FormField>
      <FormField
        v-if="test.type === 'OUTCOME' && outcomes.length"
        :label="t('storylines.conditionEditor.outcomes')"
        :hint="t('storylines.conditionEditor.outcomesHint')"
        required
        :error="error('outcomes')"
      >
        <div class="flex flex-wrap gap-x-5">
          <CheckBox
            v-for="outcome in outcomes"
            :key="outcome.key"
            :model-value="test.outcomeKeys.includes(outcome.key)"
            :label="outcome.label"
            @update:model-value="test.outcomeKeys = toggle(test.outcomeKeys, outcome.key, !!$event, outcomes.map((entry) => entry.key))"
          />
        </div>
      </FormField>
    </template>

    <div
      v-else-if="test.type === 'FLAG'"
      class="flex flex-wrap items-end gap-3"
    >
      <FormField
        v-slot="f"
        :label="t('storylines.conditionEditor.flag')"
        required
        :error="error('flag')"
        class="min-w-0 flex-1"
      >
        <SelectInput
          :id="f.id"
          :model-value="test.flagId ?? ''"
          :options="flagOptions"
          :invalid="f.invalid"
          :aria-describedby="f.describedby"
          @update:model-value="test.flagId = String($event ?? '') || null"
        />
      </FormField>
      <BaseButton
        icon="aktion-hinzufuegen"
        size="sm"
        :class="error('flag') ? 'mb-7' : 'mb-1'"
        @click="emit('create-flag')"
      >
        {{ t("storylines.conditionEditor.newFlag") }}
      </BaseButton>
    </div>

    <template v-else-if="test.type === 'QUEST_STATE'">
      <FormField
        :label="t('storylines.conditionEditor.quest')"
        required
        :error="error('quest')"
      >
        <template #default="f">
          <ContentReferenceInput
            :id="f.id"
            v-model="test.questAssetId"
            :campaign-id="campaignId"
            :types="['QUEST']"
            icon="nav-quests"
            :invalid="!!error('quest')"
          />
        </template>
      </FormField>
      <FormField
        :label="t('storylines.conditionEditor.states')"
        :hint="t('storylines.conditionEditor.statesHint')"
        required
        :error="error('states')"
      >
        <div class="flex flex-wrap gap-x-5">
          <CheckBox
            v-for="state in QUEST_STATES"
            :key="state"
            :model-value="test.states.includes(state)"
            :label="stateLabel(state)"
            @update:model-value="test.states = toggle(test.states, state, !!$event, QUEST_STATES)"
          />
        </div>
      </FormField>
    </template>

    <div
      v-else
      class="grid gap-4 @md:grid-cols-[minmax(0,1fr)_auto]"
    >
      <FormField
        :label="t('storylines.conditionEditor.subject')"
        required
        :error="error('subject')"
      >
        <template #default="f">
          <ContentReferenceInput
            :id="f.id"
            v-model="test.subjectAssetId"
            :campaign-id="campaignId"
            :types="SUBJECT_TYPES"
            icon="ui-scale"
            :invalid="!!error('subject')"
          />
        </template>
      </FormField>
      <FormField
        v-slot="f"
        :label="t('storylines.conditionEditor.minTier')"
      >
        <SelectInput
          :id="f.id"
          v-model="test.minTier"
          :options="tierOptions"
        />
      </FormField>
    </div>

    <CheckBox
      v-model="test.negated"
      :label="t('storylines.conditionEditor.negateTest')"
      :description="t('storylines.conditionEditor.negateTestHint')"
    />
  </div>
</template>
