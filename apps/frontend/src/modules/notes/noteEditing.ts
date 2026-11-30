import { useQueryClient } from "@tanstack/vue-query";
import { computed, reactive, ref, type Ref } from "vue";

import { errorMessageKey, isApiError, isVersionConflict } from "@/core/api/errors";
import { campaignKey } from "@/core/api/queryClient";
import { useAppI18n } from "@/core/i18n";

import { createNote, type FullNote, type NoteCategory, type NoteVisibility, updateNote } from "./api";
import { noteQuery } from "./queries";

export const NAME_MAX = 200;
export const SUMMARY_MAX = 500;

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

const FIELDS = ["name", "category", "status", "summary", "content", "visibility", "visibleTo", "pinned", "gmNotes"] as const;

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
 * The 412 of a change somebody else made reloads the note; errors name what the API refused
 * (`notes.errors.<reason>` where it gives one).
 */
export function useNoteEditing(options: {
  campaignId: Ref<string | null>;
  /** The note being edited; null for a new one. */
  note: Ref<FullNote | null>;
  /** Defaults of a new note (category of the page, visibility by role). */
  defaults: () => Partial<NoteForm>;
  /** Whether the editor shows and sends GM notes (game master and editors). */
  withGmNotes: Ref<boolean>;
}) {
  const { t } = useAppI18n();
  const queryClient = useQueryClient();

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
  const form = reactive<NoteForm>(blank());
  const errors = reactive({ name: "", summary: "", visibleTo: "" });
  const failure = ref("");
  const saved = ref(false);
  const busy = ref(false);

  /** Fills the form again from the note (or empty), dropping what was typed. */
  function reset(): void {
    Object.assign(form, options.note.value ? formOf(options.note.value) : blank());
    errors.name = errors.summary = errors.visibleTo = "";
    failure.value = "";
    saved.value = false;
  }

  const dirty = computed(() => {
    const base = options.note.value ? formOf(options.note.value) : blank();
    return FIELDS.some((key) => !same(form[key], base[key]));
  });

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
    saved.value = false;
    failure.value = "";
    if (!campaignId || !check()) return null;

    const next = values();
    const { gmNotes, summary, ...rest } = next;
    busy.value = true;
    try {
      let stored: FullNote;
      const current = options.note.value;
      if (!current) {
        stored = (await createNote(campaignId, {
          ...rest,
          ...(summary ? { summary } : {}),
          ...(options.withGmNotes.value && gmNotes ? { gmNotes } : {}),
        })) as FullNote;
      } else {
        const base = formOf(current);
        const changes = Object.fromEntries(
          Object.entries(next).filter(([key, value]) => {
            if (key === "gmNotes" && !options.withGmNotes.value) return false;
            const before = key === "summary" || key === "gmNotes" ? base[key as "summary"] || null : base[key as keyof NoteForm];
            return !same(value, before);
          }),
        );
        if (Object.keys(changes).length === 0) {
          saved.value = true;
          return current;
        }
        stored = (await updateNote(campaignId, current.id, {
          ...changes,
          expectedVersion: current.version,
          expectedAssetVersion: current.assetVersion,
        })) as FullNote;
      }
      queryClient.setQueryData(noteQuery(campaignId, stored.id).queryKey, stored);
      await queryClient.invalidateQueries({ queryKey: campaignKey(campaignId, "notes", "list") });
      saved.value = true;
      return stored;
    } catch (error) {
      failure.value = messageOf(error);
      if (isVersionConflict(error) && options.note.value) {
        await queryClient.invalidateQueries({ queryKey: noteQuery(campaignId, options.note.value.id).queryKey });
      }
      return null;
    } finally {
      busy.value = false;
    }
  }

  return { form, errors, failure, saved, busy, dirty, reset, save, messageOf };
}
