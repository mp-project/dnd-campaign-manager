<script setup lang="ts">
/**
 * The goals of a quest as rows: text, reached, optional, and hidden from players until revealed.
 * Rows move up and down; their order is the order players read.
 */
import BaseButton from "@/components/base/BaseButton.vue";
import CheckBox from "@/components/base/CheckBox.vue";
import FormField from "@/components/base/FormField.vue";
import IconButton from "@/components/base/IconButton.vue";
import TextInput from "@/components/base/TextInput.vue";
import { useAppI18n } from "@/core/i18n";
import { freeKey } from "@/core/ui/formRows";

import type { QuestForm } from "../questEditing";

const form = defineModel<QuestForm>("form", { required: true });
const props = defineProps<{ errors: Record<string, string> }>();

const { t } = useAppI18n();
const error = (path: string) => props.errors[path] ?? "";

function add(): void {
  form.value.goals = [...form.value.goals, { key: freeKey("goal", form.value.goals), text: "", done: false, optional: false, hidden: false }];
}
function move(index: number, by: -1 | 1): void {
  const goals = [...form.value.goals];
  const [goal] = goals.splice(index, 1);
  if (!goal) return;
  goals.splice(index + by, 0, goal);
  form.value.goals = goals;
}
</script>

<template>
  <fieldset class="flex min-w-0 flex-col gap-3">
    <legend class="sr-only">
      {{ t("quests.editor.sections.goals") }}
    </legend>
    <p class="meta">
      {{ t("quests.editor.goalsHint") }}
    </p>
    <p
      v-if="error('goals')"
      class="text-danger"
      role="alert"
    >
      {{ error("goals") }}
    </p>
    <p
      v-if="!form.goals.length"
      class="text-ink-2"
    >
      {{ t("quests.editor.noGoals") }}
    </p>
    <div
      v-for="(goal, index) in form.goals"
      :key="goal.key"
      class="card-sunk flex flex-col gap-1 p-3"
    >
      <div class="flex items-start gap-2">
        <FormField
          v-slot="f"
          :label="t('quests.editor.goal', { n: index + 1 })"
          name="goals"
          required
          :error="error(`goals.${goal.key}.text`)"
          class="min-w-0 flex-1"
        >
          <TextInput
            :id="f.id"
            v-model="goal.text"
            :invalid="f.invalid"
            :aria-describedby="f.describedby"
            :aria-required="f.required || undefined"
          />
        </FormField>
        <div class="mt-7 flex shrink-0">
          <IconButton
            icon="ui-chevron-up"
            size="sm"
            :label="t('quests.editor.moveUp', { n: index + 1 })"
            :disabled="index === 0"
            @click="move(index, -1)"
          />
          <IconButton
            icon="ui-chevron-down"
            size="sm"
            :label="t('quests.editor.moveDown', { n: index + 1 })"
            :disabled="index === form.goals.length - 1"
            @click="move(index, 1)"
          />
          <IconButton
            icon="aktion-loeschen"
            size="sm"
            :label="t('quests.editor.removeGoal', { n: index + 1 })"
            @click="form.goals = form.goals.filter((entry) => entry.key !== goal.key)"
          />
        </div>
      </div>
      <div class="flex flex-wrap gap-x-6">
        <CheckBox
          v-model="goal.done"
          :label="t('quests.editor.goalDone')"
        />
        <CheckBox
          v-model="goal.optional"
          :label="t('quests.editor.goalOptional')"
        />
        <CheckBox
          v-model="goal.hidden"
          :label="t('quests.editor.goalHidden')"
          :description="t('quests.editor.goalHiddenHint')"
        />
      </div>
    </div>
    <BaseButton
      icon="aktion-hinzufuegen"
      size="sm"
      class="self-start"
      @click="add"
    >
      {{ t("quests.editor.addGoal") }}
    </BaseButton>
  </fieldset>
</template>
