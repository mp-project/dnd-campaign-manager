import { useMutation, useQueryClient } from "@tanstack/vue-query";
import { reactive, type Ref } from "vue";

import { errorMessageKey, isApiError } from "@/core/api/errors";
import { campaignKey } from "@/core/api/queryClient";
import { useAppI18n } from "@/core/i18n";
import { useVersionedForm } from "@/core/ui/versionedForm";

import { createNote, type FullNote, type NoteCategory, type NoteVisibility, updateNote } from "./api";
import { editableNoteQuery } from "./queries";

const NAME_MAX = 200;
const SUMMARY_MAX = 500;

export type NoteForm = {
  name: string;
  category: NoteCategory;
  status: "DRAFT" | "ACTIVE";
  summary: string;
  content: string;
  visibility: NoteVisibility;
  visibleTo: string[];
  pinned: boolean;
  gmNotes: string;
};

function formOf(note: FullNote): NoteForm {
  return {
    name: note.name,
    category: note.category,
    status: note.status === "DRAFT" ? "DRAFT" : "ACTIVE",
    summary: note.summary ?? "",
    content: note.content,
    visibility: note.visibility,
    visibleTo: [...note.visibleTo],
    pinned: note.pinned,
    gmNotes: note.gmNotes ?? "",
  };
}

const same = (a: unknown, b: unknown) =>
  Array.isArray(a) && Array.isArray(b) ? [...a].sort().join() === [...b].sort().join() : a === b;

/**
 * The editing of one note, shared by the game master's drawer and the players' editor: the form,
 * the check before sending, and saving (create, or only the changed fields with both versions).
 * Built on `useVersionedForm`: a change somebody else saves meanwhile (realtime, refetch) only
 * fills fields that weren't touched, and a 412 keeps the input and offers reload or keep
 * (`conflict`). Errors name what the API refused (`notes.errors.<reason>` where it gives one).
 */
export function useNoteEditing(options: {
  campaignId: Ref<string | null>;
  /** The note being edited; null for a new one (or while it loads). */
  note: Ref<FullNote | null>;
  /** What is being edited (the note's id, "new" …); another one drops the input. */
  key: () => unknown;
  /** Defaults of a new note (category of the page, visibility by role). */
  defaults: () => Partial<NoteForm>;
  /** Whether the editor shows and sends GM notes (game master and editors). */
  withGmNotes: Ref<boolean>;
}) {
  const { t } = useAppI18n();
  const queryClient = useQueryClient();
  const createMutation = useMutation({ mutationFn: (args: Parameters<typeof createNote>) => createNote(...args) });
  const updateMutation = useMutation({ mutationFn: (args: Parameters<typeof updateNote>) => updateNote(...args) });

  const blank = (): NoteForm => ({
    name: "",
    category: "NOTE",
    status: "ACTIVE",
    summary: "",
    content: "",
    visibility: "PRIVATE",
    visibleTo: [],
    pinned: false,
    gmNotes: "",
    ...options.defaults(),
  });
  const editing = useVersionedForm<NoteForm>({
    stored: () => (options.note.value ? formOf(options.note.value) : null),
    blank,
    key: options.key,
    same,
  });
  const form = editing.form as NoteForm;
  const errors = reactive({ name: "", summary: "", visibleTo: "" });

  /** Fills the form again from the note (or empty), dropping what was typed. */
  function reset(): void {
    editing.discard();
    errors.name = errors.summary = errors.visibleTo = "";
  }

  function check(): boolean {
    errors.name = form.name.trim() ? (form.name.trim().length > NAME_MAX ? t("notes.editor.tooLong", { max: NAME_MAX }) : "") : t("notes.editor.nameRequired");
    errors.summary = form.summary.trim().length > SUMMARY_MAX ? t("notes.editor.tooLong", { max: SUMMARY_MAX }) : "";
    errors.visibleTo = form.visibility === "SELECTED" && form.visibleTo.length === 0 ? t("notes.editor.readersRequired") : "";
    return !errors.name && !errors.summary && !errors.visibleTo;
  }

  /** What the form sends: trimmed, empty optional texts as null, readers only for `SELECTED`. */
  function values() {
    return {
      name: form.name.trim(),
      category: form.category,
      status: form.status,
      summary: form.summary.trim() || null,
      content: form.content,
      visibility: form.visibility,
      visibleTo: form.visibility === "SELECTED" ? [...form.visibleTo] : [],
      pinned: form.pinned,
      gmNotes: form.gmNotes.trim() || null,
    };
  }

  function messageOf(error: unknown): string {
    const reason = isApiError(error) ? (error.details as { reason?: unknown } | undefined)?.reason : undefined;
    // i18n-dynamic: notes.errors.*
    if (reason === "shareNotesDisabled" || reason === "notAuthor" || reason === "gmNotes") return t(`notes.errors.${reason}`);
    return t(errorMessageKey(error));
  }

  /** Saves and returns the stored note, or null when nothing was sent or the API refused it. */
  async function save(): Promise<FullNote | null> {
    const campaignId = options.campaignId.value;
    editing.saved.value = false;
    editing.failure.value = "";
    if (!campaignId || !check()) return null;

    const next = values();
    const current = options.note.value;
    let changes: Partial<ReturnType<typeof values>> = {};
    if (current) {
      // Against what the form was filled with: after a 412 that is the newest version.
      const base = editing.base();
      changes = Object.fromEntries(
        Object.entries(next).filter(([key, value]) => {
          if (key === "gmNotes" && !options.withGmNotes.value) return false;
          const before = key === "summary" || key === "gmNotes" ? base[key as "summary"] || null : base[key as keyof NoteForm];
          return !same(value, before);
        }),
      );
      if (Object.keys(changes).length === 0) {
        editing.saved.value = true;
        editing.conflict.value = false;
        editing.conflictFields.value = [];
        return current;
      }
    }

    const stored = await editing.submit(
      async () => {
        const { gmNotes, summary, ...rest } = next;
        const result = current
          ? await updateMutation.mutateAsync([
              campaignId,
              current.id,
              { ...changes, expectedVersion: current.version, expectedAssetVersion: current.assetVersion },
            ])
          : await createMutation.mutateAsync([
              campaignId,
              {
                ...rest,
                ...(summary ? { summary } : {}),
                ...(options.withGmNotes.value && gmNotes ? { gmNotes } : {}),
              },
            ]);
        return result as FullNote;
      },
      {
        messageOf,
        reload: () =>
          current ? queryClient.invalidateQueries({ queryKey: editableNoteQuery(campaignId, current.id).queryKey }) : Promise.resolve(),
      },
    );
    if (!stored) return null;
    queryClient.setQueryData(editableNoteQuery(campaignId, stored.id).queryKey, stored);
    await queryClient.invalidateQueries({ queryKey: campaignKey(campaignId, "notes") });
    return stored;
  }

  return {
    form,
    errors,
    failure: editing.failure,
    conflict: editing.conflict,
    conflictFields: editing.conflictFields,
    asked: editing.asked,
    keep: editing.keep,
    saved: editing.saved,
    busy: editing.busy,
    dirty: editing.dirty,
    unsaved: editing.unsaved,
    reset,
    save,
    messageOf,
  };
}
