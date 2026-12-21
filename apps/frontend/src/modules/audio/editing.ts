import { useMutation, useQueryClient } from "@tanstack/vue-query";
import { reactive, type Ref, watch } from "vue";

import { errorMessageKey, isApiError } from "@/core/api/errors";
import { campaignKey } from "@/core/api/queryClient";
import { useAppI18n } from "@/core/i18n";
import { useVersionedForm } from "@/core/ui/versionedForm";

import {
  createPlaylist,
  type CreatePlaylistBody,
  createSound,
  type CreateSoundBody,
  type FullPlaylist,
  type FullSound,
  type PlaylistMood,
  type SoundKind,
  updatePlaylist,
  type UpdatePlaylistBody,
  updateSound,
  type UpdateSoundBody,
} from "./api";
import { editablePlaylistQuery, editableSoundQuery } from "./queries";

const NAME_MAX = 200;
const SUMMARY_MAX = 500;
const VOLUME_MAX = 100;

type Status = "DRAFT" | "ACTIVE";

export type PlaylistForm = { name: string; summary: string; status: Status; mood: PlaylistMood };
export type SoundForm = { name: string; summary: string; status: Status; kind: SoundKind; volume: number; loop: boolean };

const statusOf = (status: string): Status => (status === "DRAFT" ? "DRAFT" : "ACTIVE");

function playlistFormOf(playlist: FullPlaylist): PlaylistForm {
  return { name: playlist.name, summary: playlist.summary ?? "", status: statusOf(playlist.status), mood: playlist.mood };
}

export function blankPlaylistForm(): PlaylistForm {
  return { name: "", summary: "", status: "ACTIVE", mood: "CALM" };
}

function soundFormOf(sound: FullSound): SoundForm {
  return { name: sound.name, summary: sound.summary ?? "", status: statusOf(sound.status), kind: sound.kind, volume: sound.volume, loop: sound.loop };
}

/** A new sound of a kind: ambience loops, an effect plays once (as the API defaults them). */
export function blankSoundForm(kind: SoundKind): SoundForm {
  return { name: "", summary: "", status: "ACTIVE", kind, volume: 80, loop: kind === "AMBIENCE" };
}

type Values = Record<string, unknown>;
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

function valuesOf(form: PlaylistForm | SoundForm): Values {
  return { ...form, name: form.name.trim(), summary: form.summary.trim() || null };
}

/** A create request, without empty values. */
export function createBodyOf(form: PlaylistForm | SoundForm): Values {
  return Object.fromEntries(Object.entries(valuesOf(form)).filter(([, value]) => value !== null));
}

/** The fields an update sends: those whose value differs from what the form started from. */
export function changesOf(form: PlaylistForm | SoundForm, base: PlaylistForm | SoundForm): Values {
  const next = valuesOf(form);
  const before = valuesOf(base);
  return Object.fromEntries(Object.entries(next).filter(([key, value]) => !same(value, before[key])));
}

export type AudioErrorField = "name" | "summary" | "volume";
const FIELDS: AudioErrorField[] = ["name", "summary", "volume"];
type Issue = { key: "nameRequired" | "tooLong" | "volume"; params?: Record<string, number> };

/** The API's rules for the form, as issues by field (`audio.editor.errors.<key>`). */
export function checkAudioForm(form: PlaylistForm | SoundForm): Map<AudioErrorField, Issue> {
  const issues = new Map<AudioErrorField, Issue>();
  const name = form.name.trim();
  if (!name) issues.set("name", { key: "nameRequired" });
  else if (name.length > NAME_MAX) issues.set("name", { key: "tooLong", params: { max: NAME_MAX } });
  if (form.summary.trim().length > SUMMARY_MAX) issues.set("summary", { key: "tooLong", params: { max: SUMMARY_MAX } });
  if ("volume" in form && !(Number.isInteger(form.volume) && form.volume >= 0 && form.volume <= VOLUME_MAX)) {
    issues.set("volume", { key: "volume", params: { max: VOLUME_MAX } });
  }
  return issues;
}

type Stored = { id: string; version: number; assetVersion: number; name: string };

/**
 * The editing of a playlist or sound in its drawer on `useVersionedForm`: the form, the checks
 * before sending, and saving (create, or only the changed fields with both versions).
 */
function useAudioEditing<F extends PlaylistForm | SoundForm, S extends Stored>(options: {
  campaignId: Ref<string | null>;
  stored: Ref<S | null>;
  key: () => unknown;
  formOf: (stored: S) => F;
  blank: () => F;
  create: (campaignId: string, body: Values) => Promise<S>;
  update: (campaignId: string, id: string, body: Values) => Promise<S>;
  queryKeyOf: (campaignId: string, id: string) => readonly unknown[];
}) {
  const { t } = useAppI18n();
  const queryClient = useQueryClient();
  const createMutation = useMutation({ mutationFn: (args: [string, Values]) => options.create(...args) });
  const updateMutation = useMutation({ mutationFn: (args: [string, string, Values]) => options.update(...args) });

  const editing = useVersionedForm<F>({
    stored: () => (options.stored.value ? options.formOf(options.stored.value) : null),
    blank: options.blank,
    key: options.key,
    same,
  });
  const form = editing.form as F;
  const errors = reactive({ name: "", summary: "", volume: "" } as Record<AudioErrorField, string>);
  for (const field of FIELDS) {
    watch(
      () => (form as Record<string, unknown>)[field],
      () => {
        errors[field] = "";
      },
    );
  }
  const clearErrors = () => FIELDS.forEach((field) => (errors[field] = ""));

  function check(): boolean {
    clearErrors();
    for (const [field, issue] of checkAudioForm(form)) {
      // i18n-dynamic: audio.editor.errors.*
      errors[field] = t(`audio.editor.errors.${issue.key}`, issue.params ?? {});
    }
    return FIELDS.every((field) => !errors[field]);
  }

  /** Marks the fields a refused request names, else says it in general. */
  function messageOf(error: unknown): string {
    if (isApiError(error) && error.status === 400 && Array.isArray(error.details)) {
      for (const issue of error.details as Array<{ path?: unknown }>) {
        const first = Array.isArray(issue.path) ? String(issue.path[0]) : "";
        if ((FIELDS as string[]).includes(first)) errors[first as AudioErrorField] = t("audio.editor.errors.rule");
      }
      return t("audio.editor.errors.refused");
    }
    return t(errorMessageKey(error));
  }

  /** Saves and returns what is stored, or null when the form is refused (here or by the API). */
  async function save(): Promise<S | null> {
    const campaignId = options.campaignId.value;
    editing.saved.value = false;
    editing.failure.value = "";
    if (!campaignId || !check()) return null;
    const current = options.stored.value;
    let changes: Values = {};
    if (current) {
      changes = changesOf(form, editing.base());
      if (Object.keys(changes).length === 0) {
        editing.saved.value = true;
        editing.conflict.value = false;
        editing.conflictFields.value = [];
        return current;
      }
    }
    const stored = await editing.submit(
      () =>
        current
          ? updateMutation.mutateAsync([campaignId, current.id, { ...changes, expectedVersion: current.version, expectedAssetVersion: current.assetVersion }])
          : createMutation.mutateAsync([campaignId, createBodyOf(form)]),
      {
        messageOf,
        reload: () => (current ? queryClient.invalidateQueries({ queryKey: options.queryKeyOf(campaignId, current.id) }) : Promise.resolve()),
      },
    );
    if (!stored) return null;
    queryClient.setQueryData(options.queryKeyOf(campaignId, stored.id), stored);
    await queryClient.invalidateQueries({ queryKey: campaignKey(campaignId, "audio") });
    return stored;
  }

  return {
    form,
    errors,
    failure: editing.failure,
    conflict: editing.conflict,
    asked: editing.asked,
    busy: editing.busy,
    unsaved: editing.unsaved,
    keep: editing.keep,
    reset: () => {
      editing.discard();
      clearErrors();
    },
    save,
  };
}

export function usePlaylistEditing(options: { campaignId: Ref<string | null>; playlist: Ref<FullPlaylist | null>; key: () => unknown }) {
  return useAudioEditing<PlaylistForm, FullPlaylist>({
    campaignId: options.campaignId,
    stored: options.playlist,
    key: options.key,
    formOf: playlistFormOf,
    blank: blankPlaylistForm,
    create: (campaignId, body) => createPlaylist(campaignId, body as CreatePlaylistBody),
    update: (campaignId, id, body) => updatePlaylist(campaignId, id, body as UpdatePlaylistBody) as Promise<FullPlaylist>,
    queryKeyOf: (campaignId, id) => editablePlaylistQuery(campaignId, id).queryKey,
  });
}

export function useSoundEditing(options: { campaignId: Ref<string | null>; sound: Ref<FullSound | null>; key: () => unknown; kind: () => SoundKind }) {
  return useAudioEditing<SoundForm, FullSound>({
    campaignId: options.campaignId,
    stored: options.sound,
    key: options.key,
    formOf: soundFormOf,
    blank: () => blankSoundForm(options.kind()),
    create: (campaignId, body) => createSound(campaignId, body as CreateSoundBody),
    update: (campaignId, id, body) => updateSound(campaignId, id, body as UpdateSoundBody) as Promise<FullSound>,
    queryKeyOf: (campaignId, id) => editableSoundQuery(campaignId, id).queryKey,
  });
}
