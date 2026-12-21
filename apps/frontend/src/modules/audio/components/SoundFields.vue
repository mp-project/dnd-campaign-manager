<script setup lang="ts">
/**
 * The plain fields of a sound in its editor, one part per section: `basics` (name, kind, summary,
 * status) and `playback` (volume and whether it repeats).
 */
import { computed } from "vue";

import FormField from "@/components/base/FormField.vue";
import RangeField from "@/components/base/RangeField.vue";
import SegmentedControl from "@/components/base/SegmentedControl.vue";
import TextInput from "@/components/base/TextInput.vue";
import ToggleSwitch from "@/components/base/ToggleSwitch.vue";
import { useAppI18n } from "@/core/i18n";
import { useLibraryRulesets } from "@/core/campaign/libraryRulesets";

import type { AudioErrorField, SoundForm } from "../editing";

const form = defineModel<SoundForm>("form", { required: true });
defineProps<{ errors: Record<AudioErrorField, string>; part: "basics" | "playback" }>();

const { t } = useAppI18n();
const { inLibrary } = useLibraryRulesets();
const kindOptions = computed(() => [
  { value: "AMBIENCE" as const, label: t("audio.kinds.AMBIENCE"), icon: "ui-volume" as const },
  { value: "EFFECT" as const, label: t("audio.kinds.EFFECT"), icon: "ui-sparkle" as const },
]);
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
        :label="t('audio.editor.name')"
        name="name"
        required
        :error="errors.name"
      >
        <TextInput
          :id="f.id"
          v-model="form.name"
          :placeholder="form.kind === 'AMBIENCE' ? t('audio.editor.ambienceNamePlaceholder') : t('audio.editor.effectNamePlaceholder')"
          :invalid="f.invalid"
          :aria-describedby="f.describedby"
          :aria-required="f.required || undefined"
        />
      </FormField>
      <FormField
        :label="t('audio.editor.kind')"
        name="kind"
        :hint="form.kind === 'AMBIENCE' ? t('audio.editor.kindHintAmbience') : t('audio.editor.kindHintEffect')"
      >
        <SegmentedControl
          v-model="form.kind"
          :options="kindOptions"
          :label="t('audio.editor.kind')"
        />
      </FormField>
      <FormField
        v-slot="f"
        :label="t('audio.editor.summary')"
        name="summary"
        :hint="t('audio.editor.soundSummaryHint')"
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
    </template>
    <template v-else>
      <FormField
        :label="t('audio.editor.volume')"
        name="volume"
        :hint="t('audio.editor.volumeHint')"
        :error="errors.volume"
      >
        <RangeField
          v-model="form.volume"
          :label="t('audio.editor.volume')"
          hide-label
        />
      </FormField>
      <ToggleSwitch
        v-model="form.loop"
        :label="t('audio.editor.loop')"
        :description="t('audio.editor.loopHint')"
      />
    </template>
  </div>
</template>
