<script setup lang="ts">
/**
 * The plain fields of a quest, one part per editor section: `basics` (name, kind, summary, status,
 * repetition), `parties` (giver and hand-in, a person or faction, and the place) and `texts`
 * (description, the game master's notes).
 */
import { computed } from "vue";

import FormField from "@/components/base/FormField.vue";
import SegmentedControl from "@/components/base/SegmentedControl.vue";
import SelectInput from "@/components/base/SelectInput.vue";
import TextArea from "@/components/base/TextArea.vue";
import TextInput from "@/components/base/TextInput.vue";
import ToggleSwitch from "@/components/base/ToggleSwitch.vue";
import RichTextEditor from "@/components/editor/RichTextEditor.vue";
import { useAppI18n } from "@/core/i18n";
import ContentReferenceInput from "@/modules/search/components/ContentReferenceInput.vue";
import { useLibraryRulesets } from "@/core/campaign/libraryRulesets";

import { QUEST_TYPES } from "../model";
import type { QuestForm } from "../questEditing";

const form = defineModel<QuestForm>("form", { required: true });
const props = defineProps<{
  campaignId: string;
  errors: Record<string, string>;
  part: "basics" | "parties" | "texts";
}>();

const { t } = useAppI18n();
const { inLibrary } = useLibraryRulesets();
const error = (path: string) => props.errors[path] ?? "";

// i18n-dynamic: quests.types.*
const typeOptions = computed(() => QUEST_TYPES.map((value) => ({ value, label: t(`quests.types.${value}`) })));
const statusOptions = computed(() => [
  { value: "ACTIVE" as const, label: t("common.status.ACTIVE") },
  { value: "DRAFT" as const, label: t("common.status.DRAFT") },
]);
</script>

<template>
  <div class="flex flex-col gap-4">
    <template v-if="part === 'basics'">
      <FormField
        v-slot="f"
        :label="t('quests.editor.name')"
        name="name"
        required
        :error="error('name')"
      >
        <TextInput
          :id="f.id"
          v-model="form.name"
          :placeholder="t('quests.editor.namePlaceholder')"
          :invalid="f.invalid"
          :aria-describedby="f.describedby"
          :aria-required="f.required || undefined"
        />
      </FormField>
      <FormField
        v-slot="f"
        :label="t('quests.editor.type')"
        name="type"
        :hint="t('quests.editor.typeHint')"
      >
        <SelectInput
          :id="f.id"
          v-model="form.type"
          :options="typeOptions"
          :aria-describedby="f.describedby"
        />
      </FormField>
      <FormField
        v-slot="f"
        :label="t('quests.editor.summary')"
        name="summary"
        :hint="t('quests.editor.summaryHint')"
        :error="error('summary')"
      >
        <TextInput
          :id="f.id"
          v-model="form.summary"
          :invalid="f.invalid"
          :aria-describedby="f.describedby"
        />
      </FormField>
      <FormField
        :label="t('quests.editor.status')"
        name="status"
        :hint="inLibrary() ? t('campaigns.library.statusHint') : t('quests.editor.statusHint')"
      >
        <SegmentedControl
          v-model="form.status"
          :options="statusOptions"
          :label="t('quests.editor.status')"
        />
      </FormField>
      <ToggleSwitch
        v-model="form.repeatable"
        :label="t('quests.editor.repeatable')"
        :description="t('quests.editor.repeatableHint')"
      />
      <FormField
        v-if="form.repeatable"
        v-slot="f"
        :label="t('quests.editor.maxRuns')"
        name="maxRuns"
        :hint="t('quests.editor.maxRunsHint')"
        :error="error('maxRuns')"
      >
        <TextInput
          :id="f.id"
          v-model="form.maxRuns"
          inputmode="numeric"
          class="max-w-40"
          :invalid="f.invalid"
          :aria-describedby="f.describedby"
        />
      </FormField>
    </template>

    <template v-else-if="part === 'parties'">
      <FormField
        :label="t('quests.editor.giver')"
        name="giverAssetId"
        :error="error('giverAssetId')"
      >
        <ContentReferenceInput
          id="quest-giver"
          v-model="form.giverAssetId"
          :campaign-id="campaignId"
          :types="['NPC', 'FACTION']"
          icon="ui-user"
          :hint="t('quests.editor.partySearch')"
          :invalid="!!error('giverAssetId')"
        />
      </FormField>
      <FormField
        :label="t('quests.editor.handIn')"
        name="handInAssetId"
        :error="error('handInAssetId')"
      >
        <ContentReferenceInput
          id="quest-hand-in"
          v-model="form.handInAssetId"
          :campaign-id="campaignId"
          :types="['NPC', 'FACTION']"
          icon="ui-user"
          :hint="t('quests.editor.handInHint')"
          :invalid="!!error('handInAssetId')"
        />
      </FormField>
      <FormField
        :label="t('quests.editor.location')"
        name="locationAssetId"
        :error="error('locationAssetId')"
      >
        <ContentReferenceInput
          id="quest-location"
          v-model="form.locationAssetId"
          :campaign-id="campaignId"
          :types="['LOCATION']"
          icon="nav-orte"
          :hint="t('quests.editor.locationHint')"
          :invalid="!!error('locationAssetId')"
        />
      </FormField>
    </template>

    <template v-else>
      <FormField
        v-slot="f"
        :label="t('quests.editor.description')"
        name="description"
        :hint="t('quests.editor.descriptionHint')"
        :error="error('description')"
      >
        <RichTextEditor
          :id="f.id"
          v-model="form.description"
          :invalid="f.invalid"
        />
      </FormField>
      <FormField
        v-slot="f"
        :label="t('quests.editor.gmNotes')"
        name="gmNotes"
        :hint="t('quests.editor.gmNotesHint')"
        :error="error('gmNotes')"
      >
        <TextArea
          :id="f.id"
          v-model="form.gmNotes"
          :rows="4"
          :invalid="f.invalid"
          :aria-describedby="f.describedby"
        />
      </FormField>
    </template>
  </div>
</template>
