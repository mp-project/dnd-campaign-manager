<script setup lang="ts">
/**
 * The plain fields of a place, one part per editor section: `basics` (name, kind, where it lies,
 * epithet, summary, status), `visibility` (who sees it: its share), `access` (accessibility with
 * its condition, condition of the place) and `texts` (description, secret with its reveal, game
 * master's notes).
 */
import { computed } from "vue";

import FormField from "@/components/base/FormField.vue";
import RadioCard from "@/components/base/RadioCard.vue";
import SegmentedControl from "@/components/base/SegmentedControl.vue";
import SelectInput from "@/components/base/SelectInput.vue";
import TextArea from "@/components/base/TextArea.vue";
import TextInput from "@/components/base/TextInput.vue";
import ToggleSwitch from "@/components/base/ToggleSwitch.vue";
import RichTextEditor from "@/components/editor/RichTextEditor.vue";
import { useAppI18n } from "@/core/i18n";
import ShareAudienceField from "@/modules/content-shares/components/ShareAudienceField.vue";
import { useLibraryRulesets } from "@/core/campaign/libraryRulesets";

import type { LocationListItem } from "../api";
import type { LocationErrors, LocationForm } from "../locationEditing";
import { fitsIn, LOCATION_ACCESSIBILITIES, LOCATION_ACCESSIBILITY_LOOK, LOCATION_CONDITIONS, LOCATION_TYPE_LEVELS, LOCATION_TYPES, toTree, withInside } from "../model";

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
const { inLibrary } = useLibraryRulesets();

// i18n-dynamic: locations.types.*, locations.accessibility.*, locations.conditions.*, locations.editor.accessHint.*
const typeOptions = computed(() =>
  LOCATION_TYPES.map((value) => ({ value, label: t("locations.editor.typeOption", { type: t(`locations.types.${value}`), level: LOCATION_TYPE_LEVELS[value] }) })),
);
const ownPlaces = computed(() => (props.placeId ? withInside(props.places, props.placeId) : new Set<string>()));
/** The places it may lie in: those its kind fits in, none inside itself, in tree order, indented by depth. */
const parentOptions = computed(() => [
  { value: "", label: t("locations.editor.noParent") },
  ...toTree(props.places)
    .filter((place) => !ownPlaces.value.has(place.id) && fitsIn(form.value.type, place.type))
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
        :hint="inLibrary() ? t('campaigns.library.statusHint') : t('locations.editor.statusHint')"
      >
        <SegmentedControl
          v-model="form.status"
          :options="statusOptions"
          :label="t('locations.editor.status')"
        />
      </FormField>
    </template>

    <ShareAudienceField
      v-else-if="part === 'visibility'"
      v-model:audience="form.audience"
      v-model:recipients="form.recipientMemberIds"
      name="location-audience"
      :legend="t('locations.editor.audienceLabel')"
      :note="t('locations.editor.audienceNote')"
      :players="players"
      :error="errors.recipientMemberIds"
      :draft="form.status === 'DRAFT'"
    />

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
