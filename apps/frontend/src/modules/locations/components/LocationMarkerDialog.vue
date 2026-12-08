<script setup lang="ts">
/**
 * Creating or changing one marker of a place's map: label, the content it stands for, who sees it,
 * whether its label is written on the map, and a note for the game master. A new marker lies at
 * `point` (the middle of what is on screen); it is moved on the map afterwards. Changes go through
 * `useVersionedForm` (only changed fields, a marker changed meanwhile is a conflict to settle).
 * An existing marker can be deleted here; its number is never handed out again.
 */
import { useQueryClient } from "@tanstack/vue-query";
import { computed, ref, watch } from "vue";

import BaseButton from "@/components/base/BaseButton.vue";
import FormField from "@/components/base/FormField.vue";
import RadioCard from "@/components/base/RadioCard.vue";
import TextArea from "@/components/base/TextArea.vue";
import TextInput from "@/components/base/TextInput.vue";
import ToggleSwitch from "@/components/base/ToggleSwitch.vue";
import ModalDialog from "@/components/content/ModalDialog.vue";
import InfoNote from "@/components/page/InfoNote.vue";
import VersionConflictNote from "@/components/page/VersionConflictNote.vue";
import { errorMessageKey } from "@/core/api/errors";
import { campaignKey } from "@/core/api/queryClient";
import { useAppI18n } from "@/core/i18n";
import { focusFirstInvalid } from "@/core/ui/focusInvalid";
import { useToast } from "@/core/ui/toast";
import { useVersionedForm } from "@/core/ui/versionedForm";
import ContentReferenceInput from "@/modules/search/components/ContentReferenceInput.vue";

import { createLocationMarker, deleteLocationMarker, type FullLocationMarker, updateLocationMarker } from "../api";
import type { Point } from "../mapEditing";
import {
  blankMarkerForm,
  checkMarker,
  createMarkerBodyOf,
  MARKER_LABEL_MAX,
  MARKER_NOTE_MAX,
  MARKER_VISIBILITIES,
  type MarkerErrors,
  markerChangesOf,
  markerFormOf,
} from "../markerEditing";

const props = defineProps<{
  campaignId: string;
  locationId: string;
  /** The marker to change; null for a new one at `point`. */
  marker: FullLocationMarker | null;
  point: Point;
}>();
const open = defineModel<boolean>({ default: false });
const emit = defineEmits<{ created: [id: string] }>();

const { t } = useAppI18n();
const toast = useToast();
const queryClient = useQueryClient();
const markersKey = () => campaignKey(props.campaignId, "locations", "markers", props.locationId);
const reload = () => queryClient.invalidateQueries({ queryKey: markersKey() });

const editing = useVersionedForm({
  stored: () => (props.marker ? markerFormOf(props.marker) : null),
  blank: blankMarkerForm,
  key: () => props.marker?.id ?? "new",
});
const form = editing.form;
const errors = ref<MarkerErrors>({});
const formElement = ref<HTMLFormElement | null>(null);
const deleting = ref(false);
const busy = computed(() => editing.busy.value || deleting.value);

watch(open, (now) => {
  if (now) {
    editing.discard();
    errors.value = {};
  }
});

/** Content a marker may stand for: what has a place in the campaign's world and rules. */
const TARGET_TYPES = ["LOCATION", "NOTE", "ITEM", "SPELL", "FEAT", "CLASS", "SPECIES", "BACKGROUND"] as const;

const visibilityOptions = computed(() =>
  MARKER_VISIBILITIES.map((value) => ({
    value,
    label: value === "GM_ONLY" ? t("locations.markers.visibility.GM_ONLY") : t("locations.markers.visibility.WITH_LOCATION"),
    description: value === "GM_ONLY" ? t("locations.markers.visibility.GM_ONLYHint") : t("locations.markers.visibility.WITH_LOCATIONHint"),
  })),
);

function errorText(key: keyof MarkerErrors): string | undefined {
  const error = errors.value[key];
  if (!error) return undefined;
  if (error === "required") return t("locations.markers.errors.labelRequired");
  return t("locations.markers.errors.tooLong", { max: key === "label" ? MARKER_LABEL_MAX : MARKER_NOTE_MAX });
}

async function save(): Promise<void> {
  errors.value = checkMarker(form);
  if (Object.keys(errors.value).length > 0) {
    if (formElement.value) focusFirstInvalid(formElement.value);
    return;
  }
  const marker = props.marker;
  if (marker) {
    const body = markerChangesOf(form, markerFormOf(marker), marker.version);
    if (!body) {
      open.value = false;
      return;
    }
    const result = await editing.submit(() => updateLocationMarker(props.campaignId, props.locationId, marker.id, body), {
      reload,
      messageOf: (error) => t(errorMessageKey(error)),
    });
    if (result) {
      await reload();
      open.value = false;
    }
    return;
  }
  const created = await editing.submit(() => createLocationMarker(props.campaignId, props.locationId, createMarkerBodyOf(form, props.point)), {
    reload,
    messageOf: (error) => t(errorMessageKey(error)),
  });
  if (created) {
    await reload();
    emit("created", created.id);
    open.value = false;
  }
}

const confirming = ref(false);
async function remove(): Promise<void> {
  const marker = props.marker;
  if (!marker) return;
  deleting.value = true;
  try {
    await deleteLocationMarker(props.campaignId, props.locationId, marker.id, marker.version);
    toast.show(t("locations.markers.deleted", { number: marker.number }));
    open.value = false;
  } catch (error) {
    editing.failure.value = t(errorMessageKey(error));
  } finally {
    deleting.value = false;
    confirming.value = false;
    await reload();
  }
}
</script>

<template>
  <ModalDialog
    v-model="open"
    :title="marker ? t('locations.markers.editTitle', { number: marker.number }) : t('locations.markers.newTitle')"
    :busy="busy"
  >
    <form
      ref="formElement"
      class="flex flex-col gap-4"
      novalidate
      @submit.prevent="save"
    >
      <VersionConflictNote
        v-if="editing.conflict.value"
        :asked="editing.asked.value"
        @discard="editing.discard()"
        @keep="editing.keep(save)"
      />
      <FormField
        v-slot="f"
        name="label"
        :label="t('locations.markers.label')"
        :hint="t('locations.markers.labelHint')"
        :error="errorText('label')"
        required
      >
        <TextInput
          :id="f.id"
          v-model="form.label"
          :aria-describedby="f.describedby"
          :aria-required="f.required"
          :invalid="!!errorText('label')"
          :maxlength="MARKER_LABEL_MAX"
        />
      </FormField>
      <FormField
        v-slot="f"
        name="targetAssetId"
        :label="t('locations.markers.target')"
        :hint="t('locations.markers.targetHint')"
      >
        <ContentReferenceInput
          :id="f.id"
          v-model="form.targetAssetId"
          :campaign-id="campaignId"
          :types="TARGET_TYPES"
          icon="orig-verknuepfung"
        />
      </FormField>
      <FormField
        name="visibility"
        :label="t('locations.markers.visibilityLabel')"
      >
        <div class="grid gap-2 sm:grid-cols-2">
          <RadioCard
            v-for="option in visibilityOptions"
            :key="option.value"
            v-model="form.visibility"
            :value="option.value"
            :label="option.label"
            :description="option.description"
            name="marker-visibility"
          />
        </div>
      </FormField>
      <ToggleSwitch
        v-model="form.showLabel"
        :label="t('locations.markers.showLabel')"
      />
      <FormField
        v-slot="f"
        name="gmNote"
        :label="t('locations.markers.gmNote')"
        :hint="t('locations.markers.gmNoteHint')"
        :error="errorText('gmNote')"
      >
        <TextArea
          :id="f.id"
          v-model="form.gmNote"
          :aria-describedby="f.describedby"
          :invalid="!!errorText('gmNote')"
          :rows="3"
        />
      </FormField>
      <InfoNote
        v-if="editing.failure.value"
        tone="danger"
        announce
      >
        {{ editing.failure.value }}
      </InfoNote>
      <InfoNote
        v-if="confirming && marker"
        tone="danger"
      >
        {{ t("locations.markers.deleteText", { number: marker.number }) }}
      </InfoNote>
      <button
        type="submit"
        class="hidden"
        tabindex="-1"
        aria-hidden="true"
      />
    </form>
    <template #footer>
      <BaseButton
        v-if="marker && !confirming"
        variant="ghost"
        icon="aktion-loeschen"
        class="mr-auto"
        :disabled="busy"
        @click="confirming = true"
      >
        {{ t("locations.markers.delete") }}
      </BaseButton>
      <BaseButton
        v-if="marker && confirming"
        variant="danger"
        icon="aktion-loeschen"
        class="mr-auto"
        :loading="deleting"
        @click="remove"
      >
        {{ t("locations.markers.deleteConfirm") }}
      </BaseButton>
      <BaseButton
        :disabled="busy"
        @click="confirming ? (confirming = false) : (open = false)"
      >
        {{ t("common.actions.cancel") }}
      </BaseButton>
      <BaseButton
        variant="primary"
        icon="aktion-speichern"
        :loading="editing.busy.value"
        :disabled="deleting || confirming"
        @click="save"
      >
        {{ marker ? t("locations.markers.save") : t("locations.markers.create") }}
      </BaseButton>
    </template>
  </ModalDialog>
</template>
