<script setup lang="ts">
/**
 * The plain fields of a scene, one part per editor section: `basics` (name, kind with how an end
 * turns out and the storyline it leads into or, for a side scene, its entry condition and whether
 * it comes back, act, place,
 * summary, status) and `texts` (read-aloud text, description, an end's
 * epilogue, the game master's notes).
 */
import { computed, ref } from "vue";

import BaseButton from "@/components/base/BaseButton.vue";
import FormField from "@/components/base/FormField.vue";
import SegmentedControl from "@/components/base/SegmentedControl.vue";
import SelectInput from "@/components/base/SelectInput.vue";
import TextArea from "@/components/base/TextArea.vue";
import TextInput from "@/components/base/TextInput.vue";
import ToggleSwitch from "@/components/base/ToggleSwitch.vue";
import RichTextEditor from "@/components/editor/RichTextEditor.vue";
import InfoNote from "@/components/page/InfoNote.vue";
import { useCampaignQuery } from "@/core/campaign/campaignQuery";
import { useAppI18n } from "@/core/i18n";
import { campaignFlagsQuery } from "@/modules/campaign-state/queries";
import ContentReferenceInput from "@/modules/search/components/ContentReferenceInput.vue";

import type { Storyline, StorylineAct, StorylineEndKind } from "../api";
import { type ConditionNames, useConditionReferences, useConditionText } from "../conditions";
import type { SectionForm } from "../sectionEditing";
import ConditionEditorDialog from "./conditions/ConditionEditorDialog.vue";

const form = defineModel<SectionForm>("form", { required: true });
const props = defineProps<{
  campaignId: string;
  errors: Record<string, string>;
  part: "basics" | "texts";
  acts: readonly StorylineAct[];
  storyline: Pick<Storyline, "assetId" | "sections" | "references">;
}>();

const { t } = useAppI18n();
const error = (path: string) => props.errors[path] ?? "";

const END_KINDS: readonly StorylineEndKind[] = ["GOOD", "BITTER", "BAD", "OPEN"];
// i18n-dynamic: storylines.kinds.*, storylines.endKinds.*
const kindOptions = computed(() => (["START", "SCENE", "SIDE", "END"] as const).map((value) => ({ value, label: t(`storylines.kinds.${value}`) })));
const endKindOptions = computed(() => [
  { value: "" as const, label: t("storylines.editor.chooseEndKind") },
  ...END_KINDS.map((value) => ({ value, label: t(`storylines.endKinds.${value}`) })),
]);
const actOptions = computed(() => [
  { value: "", label: t("storylines.tree.noAct") },
  ...props.acts.map((act) => ({ value: act.key, label: act.title })),
]);
const statusOptions = computed(() => [
  { value: "DRAFT" as const, label: t("common.status.DRAFT") },
  { value: "ACTIVE" as const, label: t("common.status.ACTIVE") },
]);

const flagsQuery = useCampaignQuery(() => props.campaignId, campaignFlagsQuery);
const references = useConditionReferences(
  () => props.campaignId,
  () => props.storyline.references,
  () => [form.value.entryCondition],
);
const names = computed<ConditionNames>(() => ({ sections: props.storyline.sections, references: references.value, flags: flagsQuery.data.value ?? [] }));
const conditionText = useConditionText(() => names.value);
const conditionOpen = ref(false);

/** An end says how it turns out: open until chosen otherwise. */
function chooseKind(kind: SectionForm["kind"]): void {
  form.value.kind = kind;
  if (kind === "END" && !form.value.endKind) form.value.endKind = "OPEN";
}
</script>

<template>
  <div class="flex flex-col gap-4">
    <template v-if="part === 'basics'">
      <FormField
        v-slot="f"
        :label="t('storylines.editor.sceneName')"
        name="name"
        required
        :error="error('name')"
      >
        <TextInput
          :id="f.id"
          v-model="form.name"
          :placeholder="t('storylines.editor.sceneNamePlaceholder')"
          :invalid="f.invalid"
          :aria-describedby="f.describedby"
          :aria-required="f.required || undefined"
        />
      </FormField>
      <FormField
        v-slot="f"
        :label="t('storylines.editor.kind')"
        name="kind"
        :hint="t('storylines.editor.kindHint')"
        :error="error('kind')"
      >
        <SelectInput
          :id="f.id"
          :model-value="form.kind"
          :options="kindOptions"
          :invalid="f.invalid"
          :aria-describedby="f.describedby"
          @update:model-value="chooseKind($event as SectionForm['kind'])"
        />
      </FormField>
      <ConditionEditorDialog
        v-model="conditionOpen"
        :campaign-id="campaignId"
        :storyline="storyline"
        :condition="form.entryCondition"
        :subtitle="t('storylines.editor.entryConditionSubtitle', { name: form.name.trim() || t('storylines.kinds.SIDE') })"
        purpose="ENTRY"
        @apply="form.entryCondition = $event"
      />
      <FormField
        v-if="form.kind === 'END'"
        v-slot="f"
        :label="t('storylines.editor.endKind')"
        name="endKind"
        required
        :error="error('endKind')"
      >
        <SelectInput
          :id="f.id"
          v-model="form.endKind"
          :options="endKindOptions"
          :invalid="f.invalid"
          :aria-describedby="f.describedby"
        />
      </FormField>
      <FormField
        v-if="form.kind === 'END'"
        :label="t('storylines.editor.nextStoryline')"
        name="nextStorylineAssetId"
        :error="error('nextStorylineAssetId')"
      >
        <ContentReferenceInput
          id="section-next-storyline"
          v-model="form.nextStorylineAssetId"
          :campaign-id="campaignId"
          :types="['STORYLINE']"
          icon="nav-storylines"
          :exclude="[storyline.assetId]"
          drafts
          :hint="t('storylines.editor.nextStorylineHint')"
          :invalid="!!error('nextStorylineAssetId')"
        />
      </FormField>
      <template v-if="form.kind === 'SIDE'">
        <InfoNote class="!mt-0">
          {{ t("storylines.editor.sideHint") }}
        </InfoNote>
        <FormField
          :label="t('storylines.editor.entryCondition')"
          name="entryCondition"
          :hint="t('storylines.editor.entryConditionHint')"
          :error="error('entryCondition')"
        >
          <div class="flex flex-col gap-1.5">
            <p
              class="text-sm"
              :class="form.entryCondition ? 'text-ink' : 'text-ink-3'"
            >
              {{ form.entryCondition ? conditionText.short(form.entryCondition) : t("storylines.editor.noEntryCondition") }}
            </p>
            <BaseButton
              :icon="form.entryCondition ? 'aktion-bearbeiten' : 'aktion-hinzufuegen'"
              size="sm"
              class="self-start"
              @click="conditionOpen = true"
            >
              {{ form.entryCondition ? t("storylines.conditionEditor.edit") : t("storylines.conditionEditor.add") }}
            </BaseButton>
          </div>
        </FormField>
        <FormField
          name="repeatable"
          :label="t('storylines.editor.repeatableLabel')"
          :error="error('repeatable')"
        >
          <ToggleSwitch
            v-model="form.repeatable"
            :label="t('storylines.editor.repeatable')"
            :description="t('storylines.editor.repeatableHint')"
          />
        </FormField>
      </template>
      <FormField
        v-slot="f"
        :label="t('storylines.editor.sceneAct')"
        name="actKey"
        :hint="acts.length ? undefined : t('storylines.editor.sceneActNone')"
        :error="error('actKey')"
      >
        <SelectInput
          :id="f.id"
          v-model="form.actKey"
          :options="actOptions"
          :disabled="!acts.length"
          :aria-describedby="f.describedby"
        />
      </FormField>
      <FormField
        :label="t('storylines.editor.location')"
        name="locationAssetId"
        :error="error('locationAssetId')"
      >
        <ContentReferenceInput
          id="section-location"
          v-model="form.locationAssetId"
          :campaign-id="campaignId"
          :types="['LOCATION']"
          icon="nav-orte"
          :hint="t('storylines.editor.locationHint')"
          :invalid="!!error('locationAssetId')"
        />
      </FormField>
      <FormField
        v-slot="f"
        :label="t('storylines.editor.summary')"
        name="summary"
        :hint="t('storylines.editor.sceneSummaryHint')"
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
        :label="t('storylines.editor.status')"
        name="status"
        :hint="t('storylines.editor.sceneStatusHint')"
      >
        <SegmentedControl
          v-model="form.status"
          :options="statusOptions"
          :label="t('storylines.editor.status')"
        />
      </FormField>
    </template>

    <template v-else>
      <FormField
        v-slot="f"
        :label="t('storylines.editor.readAloud')"
        name="readAloud"
        :hint="t('storylines.editor.readAloudHint')"
        :error="error('readAloud')"
      >
        <RichTextEditor
          :id="f.id"
          v-model="form.readAloud"
          :invalid="f.invalid"
        />
      </FormField>
      <FormField
        v-slot="f"
        :label="t('storylines.editor.description')"
        name="description"
        :hint="t('storylines.editor.sceneDescriptionHint')"
        :error="error('description')"
      >
        <RichTextEditor
          :id="f.id"
          v-model="form.description"
          :invalid="f.invalid"
        />
      </FormField>
      <FormField
        v-if="form.kind === 'END'"
        v-slot="f"
        :label="t('storylines.editor.epilogue')"
        name="epilogue"
        :hint="t('storylines.editor.epilogueHint')"
        :error="error('epilogue')"
      >
        <RichTextEditor
          :id="f.id"
          v-model="form.epilogue"
          :invalid="f.invalid"
        />
      </FormField>
      <FormField
        v-slot="f"
        :label="t('storylines.editor.gmNotes')"
        name="gmNotes"
        :hint="t('storylines.editor.gmNotesHint')"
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
