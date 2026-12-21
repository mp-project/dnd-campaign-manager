<script setup lang="ts">
/**
 * The file a sound plays, in its editor, saved at once: uploaded (the playing time read in the
 * browser) or chosen from the campaign's library; a new file replaces the old one (which stays in
 * the library), "Entfernen" leaves the sound without file (it can't play then).
 */
import { computed, ref } from "vue";

import BaseButton from "@/components/base/BaseButton.vue";
import Icon from "@/components/base/Icon.vue";
import InfoNote from "@/components/page/InfoNote.vue";
import { errorMessageKey } from "@/core/api/errors";
import { useAppI18n } from "@/core/i18n";
import { useToast } from "@/core/ui/toast";
import FileScanBadge from "@/modules/media/components/FileScanBadge.vue";

import type { AudioTrack, LibraryFile } from "../api";
import { clockOf } from "../player/mixer";
import { type TrackFailure, useTrackActions } from "../tracks";
import { failureKeyOf } from "../uploadFailures";
import AudioLibraryDialog from "./AudioLibraryDialog.vue";

/** `file` is what the sound plays (its primary track, else the first, as the API answers it). */
const props = defineProps<{ campaignId: string; assetId: string; file: AudioTrack | null; disabled?: boolean }>();

const { t } = useAppI18n();
const toast = useToast();
const actions = useTrackActions(
  computed(() => props.campaignId),
  () => props.assetId,
);
const input = ref<HTMLInputElement>();
const libraryOpen = ref(false);
const failure = ref<TrackFailure | null>(null);
const actionError = ref("");
const locked = computed(() => props.disabled || actions.busy.value);
const current = computed<AudioTrack[]>(() => (props.file ? [props.file] : []));

async function replaced(failures: TrackFailure[], previous: readonly AudioTrack[]): Promise<void> {
  failure.value = failures[0] ?? null;
  if (failures.length) return;
  await actions.removeTracks(previous);
  toast.show(t("audio.soundFile.saved"));
}

async function onFile(event: Event): Promise<void> {
  const target = event.target as HTMLInputElement;
  const chosen = target.files?.[0];
  target.value = "";
  if (!chosen) return;
  actionError.value = "";
  const previous = current.value;
  await replaced(await actions.upload([chosen], { firstOrder: 0 }), previous);
}

async function onChoose(files: LibraryFile[]): Promise<void> {
  actionError.value = "";
  const previous = current.value;
  const failures = await actions.attach(files.slice(0, 1), { firstOrder: 0 });
  libraryOpen.value = false;
  await replaced(failures, previous);
}

async function remove(): Promise<void> {
  actionError.value = "";
  try {
    for (const track of current.value) await actions.remove(track);
    toast.show(t("audio.soundFile.removed"));
  } catch (error) {
    actionError.value = t(errorMessageKey(error));
  }
}
</script>

<template>
  <div class="flex flex-col gap-3">
    <div
      v-if="file"
      class="flex items-center gap-3 rounded-control border border-line bg-parchment-card p-3"
    >
      <span
        class="flex size-10 shrink-0 items-center justify-center rounded-control bg-parchment-sunk text-brand"
        aria-hidden="true"
      >
        <Icon
          name="ui-music"
          :size="20"
        />
      </span>
      <span class="min-w-0 flex-1">
        <span class="block truncate font-semibold">{{ file.title ?? file.fileName }}</span>
        <span class="meta num block truncate">{{ [file.title ? file.fileName : null, clockOf(file.durationSeconds)].filter(Boolean).join(" · ") }}</span>
      </span>
      <FileScanBadge
        :status="file.status"
        class="shrink-0"
      />
    </div>
    <p
      v-else
      class="meta"
    >
      {{ t("audio.soundFile.none") }}
    </p>
    <div class="flex flex-wrap gap-2">
      <BaseButton
        icon="ui-upload"
        :loading="!!actions.uploading.value"
        :disabled="locked"
        @click="input?.click()"
      >
        {{
          actions.uploading.value
            ? t("audio.soundFile.uploading", { percent: actions.uploading.value.percent })
            : file ? t("audio.soundFile.replace") : t("audio.soundFile.upload")
        }}
      </BaseButton>
      <BaseButton
        icon="ui-music"
        :disabled="locked"
        @click="libraryOpen = true"
      >
        {{ t("audio.tracks.fromLibrary") }}
      </BaseButton>
      <BaseButton
        v-if="file"
        variant="ghost"
        icon="aktion-loeschen"
        :disabled="locked"
        @click="remove"
      >
        {{ t("audio.soundFile.remove") }}
      </BaseButton>
      <input
        ref="input"
        type="file"
        class="hidden"
        accept="audio/*"
        :aria-label="t('audio.soundFile.upload')"
        @change="onFile"
      >
    </div>
    <InfoNote
      v-if="failure"
      tone="danger"
      announce
    >
      {{ failure.name }}: {{ t(failureKeyOf(failure)) }}
    </InfoNote>
    <InfoNote
      v-if="actionError"
      tone="danger"
      announce
    >
      {{ actionError }}
    </InfoNote>
    <AudioLibraryDialog
      v-model="libraryOpen"
      :campaign-id="campaignId"
      :exclude="current.map((track) => track.mediaId)"
      single
      :busy="actions.busy.value"
      @choose="onChoose"
    />
  </div>
</template>
