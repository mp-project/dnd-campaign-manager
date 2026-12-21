<script setup lang="ts">
/**
 * The tracks of a playlist in its editor, each change saved at once: files uploaded (several at
 * once, the playing time read in the browser) or chosen from the campaign's library, moved up and
 * down, title and artist changed in the value editor, taken off with "Rückgängig" (the file stays
 * in the library).
 */
import { computed, ref } from "vue";

import BaseButton from "@/components/base/BaseButton.vue";
import IconButton from "@/components/base/IconButton.vue";
import InfoNote from "@/components/page/InfoNote.vue";
import { errorMessageKey } from "@/core/api/errors";
import { useAppI18n } from "@/core/i18n";
import { useToast } from "@/core/ui/toast";
import { editValues } from "@/core/ui/valueEditor";
import { attachMedia } from "@/modules/media/api";
import FileScanBadge from "@/modules/media/components/FileScanBadge.vue";

import type { AudioTrack, LibraryFile } from "../api";
import { clockOf } from "../player/mixer";
import { TRACK_ARTIST_MAX, TRACK_TITLE_MAX, type TrackFailure, useTrackActions } from "../tracks";
import { failureKeyOf } from "../uploadFailures";
import AudioLibraryDialog from "./AudioLibraryDialog.vue";

const props = defineProps<{ campaignId: string; assetId: string; tracks: readonly AudioTrack[]; disabled?: boolean }>();

const { t } = useAppI18n();
const toast = useToast();
const actions = useTrackActions(
  computed(() => props.campaignId),
  () => props.assetId,
);
const input = ref<HTMLInputElement>();
const libraryOpen = ref(false);
const failures = ref<TrackFailure[]>([]);
const actionError = ref("");
const locked = computed(() => props.disabled || actions.busy.value);
const nextOrder = computed(() => Math.max(-1, ...props.tracks.map((track) => track.displayOrder)) + 1);
const totalSeconds = computed(() => props.tracks.reduce((sum, track) => sum + (track.durationSeconds ?? 0), 0));
const nameOf = (track: AudioTrack) => track.title ?? track.fileName;

async function onFiles(event: Event): Promise<void> {
  const target = event.target as HTMLInputElement;
  const files = [...(target.files ?? [])];
  target.value = "";
  if (files.length === 0) return;
  actionError.value = "";
  failures.value = await actions.upload(files, { firstOrder: nextOrder.value });
  const added = files.length - failures.value.length;
  if (added > 0) toast.show(t("audio.tracks.added", added, { count: added }));
}

async function onChoose(files: LibraryFile[]): Promise<void> {
  actionError.value = "";
  failures.value = await actions.attach(files, { firstOrder: nextOrder.value });
  libraryOpen.value = false;
  const added = files.length - failures.value.length;
  if (added > 0) toast.show(t("audio.tracks.added", added, { count: added }));
}

async function attempt(work: () => Promise<void>): Promise<void> {
  actionError.value = "";
  try {
    await work();
  } catch (error) {
    actionError.value = t(errorMessageKey(error));
  }
}

function rename(track: AudioTrack, event: Event): void {
  editValues(event.currentTarget as HTMLElement, {
    title: t("audio.tracks.editTitle"),
    fields: [
      {
        key: "title",
        label: t("audio.tracks.title"),
        type: "text",
        value: track.title ?? "",
        placeholder: track.fileName,
        validate: (value) => (String(value).trim().length > TRACK_TITLE_MAX ? t("audio.editor.errors.tooLong", { max: TRACK_TITLE_MAX }) : ""),
      },
      {
        key: "artist",
        label: t("audio.tracks.artist"),
        type: "text",
        value: track.artist ?? "",
        validate: (value) => (String(value).trim().length > TRACK_ARTIST_MAX ? t("audio.editor.errors.tooLong", { max: TRACK_ARTIST_MAX }) : ""),
      },
    ],
    onSave: (values) => actions.rename(track, { title: String(values.title), artist: String(values.artist) }),
  });
}

async function remove(track: AudioTrack): Promise<void> {
  await attempt(async () => {
    await actions.remove(track);
    toast.show(t("audio.tracks.removed", { title: nameOf(track) }), {
      action: {
        label: t("common.actions.undo"),
        run: () =>
          attempt(async () => {
            await attachMedia(props.campaignId, props.assetId, {
              mediaId: track.mediaId,
              role: "TRACK",
              ...(track.title ? { title: track.title } : {}),
              ...(track.artist ? { caption: track.artist } : {}),
              displayOrder: track.displayOrder,
            });
            await actions.reload();
          }),
      },
    });
  });
}
</script>

<template>
  <div class="flex flex-col gap-4">
    <p class="text-ink-2">
      {{ t("audio.tracks.intro") }}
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
            ? t("audio.tracks.uploading", {
              index: actions.uploading.value.index + 1,
              count: actions.uploading.value.count,
              percent: actions.uploading.value.percent,
            })
            : t("audio.tracks.upload")
        }}
      </BaseButton>
      <BaseButton
        icon="ui-music"
        :disabled="locked"
        @click="libraryOpen = true"
      >
        {{ t("audio.tracks.fromLibrary") }}
      </BaseButton>
      <input
        ref="input"
        type="file"
        class="hidden"
        accept="audio/*"
        multiple
        :aria-label="t('audio.tracks.upload')"
        @change="onFiles"
      >
    </div>

    <InfoNote
      v-if="failures.length"
      tone="danger"
      announce
    >
      {{ t("audio.tracks.failed", failures.length, { count: failures.length }) }}
      <ul class="mt-1 list-disc pl-5">
        <li
          v-for="failure in failures"
          :key="failure.name"
        >
          {{ failure.name }}: {{ t(failureKeyOf(failure)) }}
        </li>
      </ul>
    </InfoNote>
    <InfoNote
      v-if="actionError"
      tone="danger"
      announce
    >
      {{ actionError }}
    </InfoNote>

    <p
      v-if="tracks.length === 0"
      class="meta"
    >
      {{ t("audio.tracks.empty") }}
    </p>
    <template v-else>
      <ol class="divide-y divide-line border-y border-line">
        <li
          v-for="(track, index) in tracks"
          :key="track.assignmentId"
          class="flex items-center gap-2 py-2"
        >
          <span class="num w-6 text-center text-[0.875rem] text-ink-3">{{ index + 1 }}</span>
          <span class="min-w-0 flex-1">
            <span class="block truncate">{{ nameOf(track) }}</span>
            <span class="meta block truncate">{{ [track.artist, track.title ? track.fileName : null].filter(Boolean).join(" · ") }}</span>
          </span>
          <FileScanBadge
            :status="track.status"
            class="shrink-0"
          />
          <span class="num shrink-0 text-[0.875rem] text-ink-2">{{ track.durationSeconds === null ? "–" : clockOf(track.durationSeconds) }}</span>
          <IconButton
            icon="ui-chevron-up"
            :label="t('audio.tracks.moveUp', { title: nameOf(track) })"
            :disabled="locked || index === 0"
            @click="attempt(() => actions.move(tracks, index, -1))"
          />
          <IconButton
            icon="ui-chevron-down"
            :label="t('audio.tracks.moveDown', { title: nameOf(track) })"
            :disabled="locked || index === tracks.length - 1"
            @click="attempt(() => actions.move(tracks, index, 1))"
          />
          <IconButton
            icon="aktion-bearbeiten"
            :label="t('audio.tracks.edit', { title: nameOf(track) })"
            :disabled="locked"
            @click="rename(track, $event)"
          />
          <IconButton
            icon="aktion-loeschen"
            :label="t('audio.tracks.remove', { title: nameOf(track) })"
            :disabled="locked"
            @click="remove(track)"
          />
        </li>
      </ol>
      <p class="meta num">
        {{ t("audio.tracks.total", tracks.length, { count: tracks.length, time: clockOf(totalSeconds) }) }}
      </p>
    </template>

    <AudioLibraryDialog
      v-model="libraryOpen"
      :campaign-id="campaignId"
      :exclude="tracks.map((track) => track.mediaId)"
      :busy="actions.busy.value"
      @choose="onChoose"
    />
  </div>
</template>
