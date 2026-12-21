<script setup lang="ts">
/**
 * What should be true before the quest is offered, as rows of a kind each: a level, another quest
 * in a state, an item, the group's reputation with someone, or free text. Only shown; nothing checks it.
 */
import { computed } from "vue";

import BaseButton from "@/components/base/BaseButton.vue";
import FormField from "@/components/base/FormField.vue";
import IconButton from "@/components/base/IconButton.vue";
import SelectInput from "@/components/base/SelectInput.vue";
import TextInput from "@/components/base/TextInput.vue";
import { useAppI18n } from "@/core/i18n";
import ContentReferenceInput from "@/modules/search/components/ContentReferenceInput.vue";

import { QUEST_STATES } from "../model";
import { blankPrerequisite, PREREQUISITE_KINDS, type PrerequisiteRow, type QuestForm } from "../questEditing";

const form = defineModel<QuestForm>("form", { required: true });
const props = defineProps<{
  campaignId: string;
  errors: Record<string, string>;
  /** The quest's own asset, which can't be its own prerequisite. */
  questAssetId: string | null;
}>();

// i18n-dynamic: quests.editor.prerequisiteKinds.*, quests.states.*
const { t } = useAppI18n();
const error = (path: string) => props.errors[path] ?? "";
const kindOptions = computed(() => PREREQUISITE_KINDS.map((value) => ({ value, label: t(`quests.editor.prerequisiteKinds.${value}`) })));
const stateOptions = computed(() => QUEST_STATES.map((value) => ({ value, label: t(`quests.states.${value}`) })));

/** A kind change keeps the key and empties what the other kind named. */
function setKind(row: PrerequisiteRow, kind: PrerequisiteRow["kind"]): void {
  Object.assign(row, { ...blankPrerequisite([]), key: row.key, kind });
}
</script>

<template>
  <fieldset class="flex min-w-0 flex-col gap-3">
    <legend class="sr-only">
      {{ t("quests.editor.sections.prerequisites") }}
    </legend>
    <p class="meta">
      {{ t("quests.editor.prerequisitesHint") }}
    </p>
    <p
      v-if="error('prerequisites')"
      class="text-danger"
      role="alert"
    >
      {{ error("prerequisites") }}
    </p>
    <p
      v-if="!form.prerequisites.length"
      class="text-ink-2"
    >
      {{ t("quests.editor.noPrerequisites") }}
    </p>
    <div
      v-for="(row, index) in form.prerequisites"
      :key="row.key"
      class="card-sunk flex flex-col gap-3 p-3"
    >
      <div class="flex items-start gap-3">
        <FormField
          v-slot="f"
          :label="t('quests.editor.prerequisiteKind', { n: index + 1 })"
          class="min-w-0 flex-1"
        >
          <SelectInput
            :id="f.id"
            :model-value="row.kind"
            :options="kindOptions"
            :aria-describedby="f.describedby"
            @update:model-value="(kind) => kind && setKind(row, kind)"
          />
        </FormField>
        <IconButton
          icon="aktion-loeschen"
          size="sm"
          class="mt-7"
          :label="t('quests.editor.removePrerequisite', { n: index + 1 })"
          @click="form.prerequisites = form.prerequisites.filter((entry) => entry.key !== row.key)"
        />
      </div>
      <FormField
        v-if="row.kind === 'LEVEL'"
        v-slot="f"
        :label="t('quests.editor.level')"
        name="prerequisites"
        required
        :error="error(`prerequisites.${row.key}.level`)"
      >
        <TextInput
          :id="f.id"
          v-model="row.level"
          inputmode="numeric"
          class="max-w-40"
          :invalid="f.invalid"
          :aria-describedby="f.describedby"
        />
      </FormField>
      <div
        v-else-if="row.kind === 'QUEST'"
        class="grid gap-4 md:grid-cols-[minmax(0,1fr)_9rem]"
      >
        <FormField
          :label="t('quests.editor.otherQuest')"
          name="prerequisites"
          required
          :error="error(`prerequisites.${row.key}.asset`)"
        >
          <ContentReferenceInput
            :id="`prerequisite-${row.key}`"
            v-model="row.assetId"
            :campaign-id="campaignId"
            :types="['QUEST']"
            icon="nav-quests"
            :exclude="questAssetId ? [questAssetId] : []"
            :invalid="!!error(`prerequisites.${row.key}.asset`)"
          />
        </FormField>
        <FormField
          v-slot="f"
          :label="t('quests.editor.otherQuestState')"
        >
          <SelectInput
            :id="f.id"
            v-model="row.state"
            :options="stateOptions"
            :aria-describedby="f.describedby"
          />
        </FormField>
      </div>
      <FormField
        v-else-if="row.kind === 'ITEM'"
        :label="t('quests.editor.item')"
        name="prerequisites"
        required
        :error="error(`prerequisites.${row.key}.asset`)"
      >
        <ContentReferenceInput
          :id="`prerequisite-${row.key}`"
          v-model="row.assetId"
          :campaign-id="campaignId"
          :types="['ITEM']"
          icon="nav-gegenstaende"
          :invalid="!!error(`prerequisites.${row.key}.asset`)"
        />
      </FormField>
      <div
        v-else-if="row.kind === 'REPUTATION'"
        class="grid gap-4 md:grid-cols-[minmax(0,1fr)_9rem]"
      >
        <FormField
          :label="t('quests.editor.reputationSubject')"
          name="prerequisites"
          required
          :error="error(`prerequisites.${row.key}.asset`)"
        >
          <ContentReferenceInput
            :id="`prerequisite-${row.key}`"
            v-model="row.assetId"
            :campaign-id="campaignId"
            :types="['FACTION', 'NPC', 'LOCATION']"
            icon="ui-scale"
            :invalid="!!error(`prerequisites.${row.key}.asset`)"
          />
        </FormField>
        <FormField
          v-slot="f"
          :label="t('quests.editor.minPoints')"
          name="prerequisites"
          required
          :hint="t('quests.editor.pointsHint')"
          :error="error(`prerequisites.${row.key}.minPoints`)"
        >
          <TextInput
            :id="f.id"
            v-model="row.minPoints"
            class="max-w-40"
            :invalid="f.invalid"
            :aria-describedby="f.describedby"
          />
        </FormField>
      </div>
      <FormField
        v-else
        v-slot="f"
        :label="t('quests.editor.prerequisiteText')"
        name="prerequisites"
        required
        :error="error(`prerequisites.${row.key}.text`)"
      >
        <TextInput
          :id="f.id"
          v-model="row.text"
          :invalid="f.invalid"
          :aria-describedby="f.describedby"
        />
      </FormField>
    </div>
    <BaseButton
      icon="aktion-hinzufuegen"
      size="sm"
      class="self-start"
      @click="form.prerequisites = [...form.prerequisites, blankPrerequisite(form.prerequisites)]"
    >
      {{ t("quests.editor.addPrerequisite") }}
    </BaseButton>
  </fieldset>
</template>
