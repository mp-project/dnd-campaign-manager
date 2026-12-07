<script setup lang="ts">
/**
 * The plain fields of a place, one part per editor section: `basics` (name, kind, where it lies,
 * epithet, summary, status), `visibility` (who sees it: its share), `access` (accessibility with
 * its condition, condition of the place) and `texts` (description, secret with its reveal, game
 * master's notes).
 */
import { computed } from "vue";

import CheckBox from "@/components/base/CheckBox.vue";
import FormField from "@/components/base/FormField.vue";
import RadioCard from "@/components/base/RadioCard.vue";
import SegmentedControl from "@/components/base/SegmentedControl.vue";
import SelectInput from "@/components/base/SelectInput.vue";
import TextArea from "@/components/base/TextArea.vue";
import TextInput from "@/components/base/TextInput.vue";
import ToggleSwitch from "@/components/base/ToggleSwitch.vue";
import RichTextEditor from "@/components/editor/RichTextEditor.vue";
import InfoNote from "@/components/page/InfoNote.vue";
import { useAppI18n } from "@/core/i18n";
import { VISIBILITY } from "@/core/ui/visibility";

import type { LocationListItem } from "../api";
import type { LocationAudience, LocationErrors, LocationForm } from "../locationEditing";
import { fitsIn, LOCATION_ACCESSIBILITIES, LOCATION_ACCESSIBILITY_LOOK, LOCATION_CONDITIONS, LOCATION_TYPE_LEVELS, LOCATION_TYPES, toTree } from "../model";

const form = defineModel<LocationForm>("form", { required: true });
const props = defineProps<{
  errors: LocationErrors;
  part: "basics" | "visibility" | "access" | "texts";
  /** Every active place of the campaign, for the parent. */
  places: readonly LocationListItem[];
  /** The place being edited; null for a new one. */
  placeId: string | null;
  /** The players a place can be shared with (membership id and name). */
  players: readonly { id: string; name: string }[];
  /** Whether the place exists, so its secret can be revealed. */
  stored: boolean;
}>();

const { t } = useAppI18n();

// i18n-dynamic: locations.types.*, locations.accessibility.*, locations.conditions.*, locations.editor.audience.*, locations.editor.accessHint.*
const typeOptions = computed(() =>
  LOCATION_TYPES.map((value) => ({ value, label: t("locations.editor.typeOption", { type: t(`locations.types.${value}`), level: LOCATION_TYPE_LEVELS[value] }) })),
);
/** The places it may lie in: of a lower level than its kind, in tree order, indented by depth. */
const parentOptions = computed(() => [
  { value: "", label: t("locations.editor.noParent") },
  ...toTree(props.places)
    .filter((place) => place.id !== props.placeId && fitsIn(form.value.type, place.type))
    .map((place) => ({ value: place.id, label: `${" ".repeat(place.depth)}${place.name} (${t(`locations.types.${place.type}`)})` })),
]);
/** A parent that no longer fits the kind stays visible, so the field can say what is wrong. */
const parentKept = computed(() => {
  const parent = props.places.find((place) => place.id === form.value.parentId);
  return parent && !fitsIn(form.value.type, parent.type) ? { value: parent.id, label: parent.name } : null;
});
const statusOptions = computed(() => [
  { value: "ACTIVE" as const, label: t("common.status.ACTIVE") },
  { value: "DRAFT" as const, label: t("common.status.DRAFT") },
]);
const conditionOptions = computed(() => LOCATION_CONDITIONS.map((value) => ({ value, label: t(`locations.conditions.${value}`) })));
const AUDIENCES: { value: LocationAudience; visibility: "gm" | "all" | "selected" }[] = [
  { value: "GM", visibility: "gm" },
  { value: "ALL_PLAYERS", visibility: "all" },
  { value: "SELECTED_PLAYERS", visibility: "selected" },
];

function toggleRecipient(id: string, chosen: boolean): void {
  const ids = form.value.recipientMemberIds.filter((other) => other !== id);
  form.value.recipientMemberIds = chosen ? [...ids, id] : ids;
}
</script>

<template>
  <div class="flex flex-col gap-4">
    <template v-if="part === 'basics'">
      <FormField
        v-slot="f"
        :label="t('locations.editor.name')"
        name="name"
        required
        :error="errors.name"
      >
        <TextInput
          :id="f.id"
          v-model="form.name"
          :placeholder="t('locations.editor.namePlaceholder')"
          :invalid="f.invalid"
          :aria-describedby="f.describedby"
          :aria-required="f.required || undefined"
        />
      </FormField>
      <div class="grid gap-4 md:grid-cols-2">
        <FormField
          v-slot="f"
          :label="t('locations.editor.type')"
          name="type"
          :hint="t('locations.editor.typeHint')"
          :error="errors.type"
        >
          <SelectInput
            :id="f.id"
            v-model="form.type"
            :options="typeOptions"
            :invalid="f.invalid"
            :aria-describedby="f.describedby"
          />
        </FormField>
        <FormField
          v-slot="f"
          :label="t('locations.editor.parent')"
          name="parentId"
          :hint="t('locations.editor.parentHint')"
          :error="errors.parentId"
        >
          <SelectInput
            :id="f.id"
            v-model="form.parentId"
            :options="parentKept ? [...parentOptions, parentKept] : parentOptions"
            :invalid="f.invalid"
            :aria-describedby="f.describedby"
          />
        </FormField>
      </div>
      <FormField
        v-slot="f"
        :label="t('locations.editor.epithet')"
        name="epithet"
        :hint="t('locations.editor.epithetHint')"
        :error="errors.epithet"
      >
        <TextInput
          :id="f.id"
          v-model="form.epithet"
          :invalid="f.invalid"
          :aria-describedby="f.describedby"
        />
      </FormField>
      <FormField
        v-slot="f"
        :label="t('locations.editor.summary')"
        name="summary"
        :hint="t('locations.editor.summaryHint')"
        :error="errors.summary"
      >
        <TextInput
          :id="f.id"
          v-model="form.summary"
          :invalid="f.invalid"
          :aria-describedby="f.describedby"
        />
      </FormField>
      <FormField
        :label="t('locations.editor.status')"
        name="status"
        :hint="t('locations.editor.statusHint')"
      >
        <SegmentedControl
          v-model="form.status"
          :options="statusOptions"
          :label="t('locations.editor.status')"
        />
      </FormField>
    </template>

    <template v-else-if="part === 'visibility'">
      <fieldset class="flex flex-col gap-2">
        <legend class="label mb-1">
          {{ t("locations.editor.audienceLabel") }}
        </legend>
        <RadioCard
          v-for="audience in AUDIENCES"
          :key="audience.value"
          v-model="form.audience"
          name="location-audience"
          :value="audience.value"
          :icon="VISIBILITY[audience.visibility].icon"
          :label="t(`locations.editor.audience.${audience.value}.label`)"
          :description="t(`locations.editor.audience.${audience.value}.hint`)"
        />
      </fieldset>
      <FormField
        v-if="form.audience === 'SELECTED_PLAYERS'"
        :label="t('locations.editor.recipients')"
        name="recipientMemberIds"
        :error="errors.recipientMemberIds"
      >
        <p
          v-if="players.length === 0"
          class="meta"
        >
          {{ t("locations.editor.noPlayers") }}
        </p>
        <div
          v-else
          class="flex flex-col"
        >
          <CheckBox
            v-for="player in players"
            :key="player.id"
            :model-value="form.recipientMemberIds.includes(player.id)"
            :label="player.name"
            @update:model-value="toggleRecipient(player.id, $event)"
          />
        </div>
      </FormField>
      <InfoNote icon="ui-eye">
        {{ t("locations.editor.audienceNote") }}
      </InfoNote>
    </template>

    <template v-else-if="part === 'access'">
      <fieldset class="flex flex-col gap-2">
        <legend class="label mb-1">
          {{ t("locations.editor.accessibility") }}
        </legend>
        <RadioCard
          v-for="value in LOCATION_ACCESSIBILITIES"
          :key="value"
          v-model="form.accessibility"
          name="location-accessibility"
          :value="value"
          :icon="LOCATION_ACCESSIBILITY_LOOK[value].icon"
          :label="t(`locations.accessibility.${value}`)"
          :description="t(`locations.editor.accessHint.${value}`)"
        />
      </fieldset>
      <FormField
        v-if="form.accessibility !== 'OPEN'"
        v-slot="f"
        :label="form.accessibility === 'HIDDEN' ? t('locations.editor.foundBy') : t('locations.editor.accessCondition')"
        name="accessCondition"
        :hint="form.accessibility === 'HIDDEN' ? t('locations.editor.foundByHint') : t('locations.editor.accessConditionHint')"
        :error="errors.accessCondition"
      >
        <TextArea
          :id="f.id"
          v-model="form.accessCondition"
          :rows="3"
          :invalid="f.invalid"
          :aria-describedby="f.describedby"
        />
      </FormField>
      <FormField
        :label="t('locations.editor.condition')"
        name="condition"
      >
        <SegmentedControl
          v-model="form.condition"
          :options="conditionOptions"
          :label="t('locations.editor.condition')"
        />
      </FormField>
    </template>

    <template v-else>
      <FormField
        v-slot="f"
        :label="t('locations.editor.description')"
        name="description"
        :hint="t('locations.editor.descriptionHint')"
        :error="errors.description"
      >
        <RichTextEditor
          :id="f.id"
          v-model="form.description"
          :invalid="f.invalid"
        />
      </FormField>
      <FormField
        v-slot="f"
        :label="t('locations.editor.secret')"
        name="secret"
        :hint="t('locations.editor.secretHint')"
        :error="errors.secret"
      >
        <RichTextEditor
          :id="f.id"
          v-model="form.secret"
          :invalid="f.invalid"
        />
      </FormField>
      <ToggleSwitch
        v-if="stored"
        v-model="form.secretRevealed"
        :disabled="!form.secret.trim()"
        :label="t('locations.editor.secretRevealed')"
        :description="form.secret.trim() ? t('locations.editor.secretRevealedHint') : t('locations.editor.secretRevealedEmpty')"
      />
      <p
        v-else
        class="meta"
      >
        {{ t("locations.editor.secretAfterSave") }}
      </p>
      <FormField
        v-slot="f"
        :label="t('locations.editor.gmNotes')"
        name="gmNotes"
        :hint="t('locations.editor.gmNotesHint')"
        :error="errors.gmNotes"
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
