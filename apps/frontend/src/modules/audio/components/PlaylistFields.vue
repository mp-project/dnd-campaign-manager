<script setup lang="ts">
/** The plain fields of a playlist in its editor: name, mood, summary and status. */
import { computed } from "vue";

import FormField from "@/components/base/FormField.vue";
import SegmentedControl from "@/components/base/SegmentedControl.vue";
import SelectInput from "@/components/base/SelectInput.vue";
import TextInput from "@/components/base/TextInput.vue";
import { useAppI18n } from "@/core/i18n";
import { useLibraryRulesets } from "@/core/campaign/libraryRulesets";

import type { AudioErrorField, PlaylistForm } from "../editing";
import { PLAYLIST_MOODS } from "../model";

const form = defineModel<PlaylistForm>("form", { required: true });
defineProps<{ errors: Record<AudioErrorField, string> }>();

const { t } = useAppI18n();
const { inLibrary } = useLibraryRulesets();
// i18n-dynamic: audio.moods.*
const moodOptions = computed(() => PLAYLIST_MOODS.map((mood) => ({ value: mood, label: t(`audio.moods.${mood}`) })));
const statusOptions = computed(() => [
  { value: "ACTIVE" as const, label: t("common.status.ACTIVE") },
  { value: "DRAFT" as const, label: t("common.status.DRAFT") },
]);
</script>

<template>
  <div class="flex flex-col gap-4">
    <FormField
      v-slot="f"
      :label="t('audio.editor.name')"
      name="name"
      required
      :error="errors.name"
    >
      <TextInput
        :id="f.id"
        v-model="form.name"
        :placeholder="t('audio.editor.playlistNamePlaceholder')"
        :invalid="f.invalid"
        :aria-describedby="f.describedby"
        :aria-required="f.required || undefined"
      />
    </FormField>
    <FormField
      v-slot="f"
      :label="t('audio.editor.mood')"
      name="mood"
      :hint="t('audio.editor.moodHint')"
    >
      <SelectInput
        :id="f.id"
        v-model="form.mood"
        :options="moodOptions"
        :aria-describedby="f.describedby"
      />
    </FormField>
    <FormField
      v-slot="f"
      :label="t('audio.editor.summary')"
      name="summary"
      :hint="t('audio.editor.playlistSummaryHint')"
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
      :label="t('audio.editor.status')"
      name="status"
      :hint="inLibrary() ? t('campaigns.library.statusHint') : t('audio.editor.statusHint')"
    >
      <SegmentedControl
        v-model="form.status"
        :options="statusOptions"
        :label="t('audio.editor.status')"
      />
    </FormField>
  </div>
</template>
