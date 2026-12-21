/**
 * A form over stored content that other people change too (optimistic locking, 412).
 *
 * - Newer stored data (realtime, refetch, one's own save) only replaces fields nobody touched;
 *   what was typed stays. If it changed a field being typed in, `conflict` is set at once (the
 *   same choice as after a 412) and `conflictFields` names those fields; every `FormField` with
 *   that `name` below the calling component marks itself (provided, see `VERSIONED_FORM`). Typing a field back to where it started (or to the other change) settles it. Another `key` (a different note, "new") fills the form afresh.
 * - `submit` runs the page's request with `busy`; a 412 keeps every input, reloads the stored
 *   content through `reload` (so untouched fields follow) and sets `conflict`: the page shows
 *   `VersionConflictNote`, whose "reload" is `discard()` and whose "keep" sends again, now against
 *   the current version and only with the fields that still differ.
 * - While a conflict is open, the form's own save sends nothing: it bumps `asked` (the note takes
 *   the focus and asks for the choice), since saving would overwrite the other change unseen. Only
 *   "keep" saves over it: the page runs its save through `keep(save)`.
 * - `dirty` says whether anything differs from what is stored; `saved` goes away with the next change;
 *   `unsaved` (dirty and not just saved) is what `useLeaveGuard` asks about.
 * - Choices save at once (`instant`: selects, switches, checkboxes, segments; texts keep the button):
 *   a change of such a field sends just that field. `fieldSaves` tells each field how it went
 *   ("saving", "saved", "failed" with the message); `FormField` with that `name` and
 *   `FieldSaveState` show it. A failed one keeps its value, so it stays `dirty` and the form's save
 *   button sends it again with the rest. A 412 reloads and tries once more, unless the field itself
 *   was changed elsewhere (then it is a conflict like any other). Instant saves and `submit` run one
 *   after the other, so each request goes out against the version the one before left; pages read
 *   the version inside their send function.
 */
import {
  computed,
  getCurrentInstance,
  type InjectionKey,
  nextTick,
  onScopeDispose,
  provide,
  reactive,
  type Ref,
  ref,
  watch,
  type UnwrapRef,
} from "vue";

import { errorMessageKey, isVersionConflict } from "@/core/api/errors";
import { useAppI18n } from "@/core/i18n";

import { reportUnsaved } from "./unsavedMarks";

const jsonSame = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
/**
 * A copy that shares nothing: the form mutates nested values in place (a switch inside a group),
 * which must not change the stored state it is compared with. Form values are plain JSON data.
 */
const copyOf = <T>(value: T): T => (typeof value === "object" && value !== null ? (JSON.parse(JSON.stringify(value)) as T) : value);

/** How the instant save of one field went (`useVersionedForm` `instant`). */
export type FieldSave = { status: "saving" | "saved" | "failed"; message?: string };

/** How long "saved" stays at a field before it goes quiet again. */
const SAVED_SHOWN_MS = 4000;

/**
 * What a versioned form tells the fields below it: a `FormField` with a `name` marks itself when
 * that name is among the conflicting fields, and shows its instant save, so no form wires either by
 * hand.
 */
export type VersionedFormContext = {
  conflictFields: Readonly<Ref<string[]>>;
  fieldSaves: Readonly<Record<string, FieldSave>>;
};
export const VERSIONED_FORM: InjectionKey<VersionedFormContext> = Symbol("versionedForm");

export function useVersionedForm<F extends Record<string, unknown>>(options: {
  /** What is stored now, as form values; null while nothing is stored (new, or still loading). */
  stored: () => F | null;
  /** The values of a new one. */
  blank: () => F;
  /** What is being edited; when it changes, the form drops its input and starts again. */
  key?: () => unknown;
  /** Whether two field values count as equal (default: same JSON). */
  same?: (a: unknown, b: unknown) => boolean;
  /**
   * Fields saved as soon as they change (choices, not texts): `send` stores one field's new value
   * and puts the answer into what `stored` reads (or reloads it before resolving).
   */
  instant?: {
    keys: ReadonlyArray<keyof F & string>;
    send: (key: keyof F & string, value: unknown) => Promise<unknown>;
    /** Loads the stored content again after a 412. */
    reload: () => Promise<unknown>;
    messageOf?: (error: unknown) => string;
  };
}) {
  const { t } = useAppI18n();
  const same = options.same ?? jsonSame;
  const current = (): F => options.stored() ?? options.blank();

  const form = reactive(copyOf(current())) as UnwrapRef<F> & F;
  /** What the form was filled with: the stored state the input is compared with. */
  let base: F = copyOf(current());
  const failure = ref("");
  const conflict = ref(false);
  /** The fields somebody else changed while they were being typed in (marked at the field). */
  const conflictFields = ref<string[]>([]);
  /** Per instant field how its last save went; no entry while there is nothing to tell. */
  const fieldSaves = reactive<Record<string, FieldSave>>({});
  // Every FormField with a `name` below the calling component finds its conflict mark here.
  if (getCurrentInstance()) provide(VERSIONED_FORM, { conflictFields, fieldSaves });
  // On a page with tabs, the tab of this form says so while a conflict is open.
  reportUnsaved(() => (conflict.value ? "conflict" : null));
  /** Per conflicting field the stored value the input started from (before the other change). */
  let origins: Partial<Record<keyof F, unknown>> = {};
  const saved = ref(false);
  const busy = ref(false);
  /** Bumped when a save was refused because a conflict is open (`VersionConflictNote` `asked`). */
  const asked = ref(0);
  /** Set by `keep` for the save it runs: that one may send over an open conflict. */
  let keeping = false;
  /** Bumped on every fill, so `dirty` recomputes although `base` is no reactive value. */
  const filled = ref(0);
  /** What the last save sent, per field, until the stored answer to it has reached the form. */
  let sent: Partial<Record<keyof F, unknown>> = {};
  /** The form as the last save sent it: only input after it can be lost. */
  let lastSent: F | null = null;

  const keys = (): Array<keyof F> => Object.keys(base) as Array<keyof F>;
  const write = (key: keyof F, value: unknown) => ((form as Record<keyof F, unknown>)[key] = copyOf(value));

  /** Fills the form from what is stored (or empty), dropping what was typed. */
  function discard(): void {
    base = copyOf(current());
    for (const key of keys()) write(key, base[key]);
    failure.value = "";
    conflict.value = false;
    conflictFields.value = [];
    origins = {};
    sent = {};
    lastSent = null;
    saved.value = false;
    asked.value = 0;
    for (const name of Object.keys(fieldSaves)) if (fieldSaves[name]?.status !== "saving") delete fieldSaves[name];
    filled.value += 1;
  }

  /**
   * Newer stored data: untouched fields follow, typed ones stay. When somebody else changed a
   * field that is being typed in too, that is a conflict right away: saving would otherwise send
   * the own input against the new version and overwrite the other change unseen. The answer to
   * one's own save is no other change: a field still as it was sent takes the stored form (the
   * server trims texts, gives rows their ids), one typed in since keeps its input.
   */
  function follow(): void {
    const stored = options.stored();
    const next = copyOf(current());
    const clashes: string[] = [];
    for (const key of Object.keys(next) as Array<keyof F>) {
      const answered = key in sent && !same(next[key], base[key]) && (same(form[key], sent[key]) || same(next[key], sent[key]));
      if (answered) {
        if (same(form[key], sent[key]) && !same(form[key], next[key])) write(key, next[key]);
        delete sent[key];
      } else if (same(form[key], base[key])) write(key, next[key]);
      else if (stored && !same(next[key], base[key]) && !same(form[key], next[key])) {
        clashes.push(String(key));
        if (!(key in origins)) origins[key] = copyOf(base[key]);
      }
    }
    base = next;
    if (clashes.length > 0) {
      conflict.value = true;
      conflictFields.value = [...new Set([...conflictFields.value, ...clashes])];
    }
    filled.value += 1;
  }

  /**
   * A conflict settles by itself when the input no longer competes: typed back to where it started
   * (nothing of one's own left, so the field takes the other change) or to the other change itself.
   * With no marked field left, the conflict is over.
   */
  function settle(): void {
    if (conflictFields.value.length === 0) return;
    const open = conflictFields.value.filter((name) => {
      const key = name as keyof F;
      if (key in origins && same(form[key], origins[key])) {
        write(key, base[key]);
        return false;
      }
      return !same(form[key], base[key]);
    });
    if (open.length === conflictFields.value.length) return;
    for (const name of conflictFields.value) if (!open.includes(name)) delete origins[name as keyof F];
    conflictFields.value = open;
    if (open.length === 0) conflict.value = false;
  }

  // Compared by value: a key built anew on every evaluation (an array) must not start the form over.
  watch(() => JSON.stringify(options.key?.() ?? null), discard);
  watch(() => options.stored(), follow);
  watch(() => conflictFields.value.map((name) => JSON.stringify(form[name as keyof F])), settle);
  // Pages clear the marks themselves after saving; the start values go with them.
  watch(conflictFields, (names) => {
    if (names.length === 0) origins = {};
  });

  /** A field whose instant save is on its way counts as stored: there is nothing to save or lose. */
  const sending = (key: keyof F) => fieldSaves[String(key)]?.status === "saving";
  const dirty = computed(() => {
    void filled.value;
    return keys().some((key) => !same(form[key], base[key]) && !sending(key));
  });
  watch(dirty, (isDirty) => {
    if (isDirty) saved.value = false;
  });
  /** Input that would be lost on leaving: changed and not just saved (a new one stays "dirty"). */
  const unsaved = computed(() => {
    if (!dirty.value || !saved.value) return dirty.value;
    return lastSent !== null && keys().some((key) => !same(form[key], lastSent![key]));
  });

  /** The keys whose input differs from what is stored. */
  function changedKeys(): Array<keyof F> {
    return keys().filter((key) => !same(form[key], base[key]));
  }

  /** Saves run one after the other, each against the version the one before left. */
  let queue: Promise<unknown> = Promise.resolve();
  function serial<T>(task: () => Promise<T>): Promise<T> {
    const run = queue.then(task);
    queue = run.catch(() => undefined);
    return run;
  }

  // "Saved" goes quiet after a while; the timers end with the form.
  const quiet = new Map<string, ReturnType<typeof setTimeout>>();
  onScopeDispose(() => quiet.forEach((timer) => clearTimeout(timer)));
  function tell(name: string, state: FieldSave | null): void {
    clearTimeout(quiet.get(name));
    quiet.delete(name);
    if (!state) {
      delete fieldSaves[name];
      return;
    }
    fieldSaves[name] = state;
    if (state.status === "saved") {
      quiet.set(
        name,
        setTimeout(() => {
          if (fieldSaves[name]?.status === "saved") delete fieldSaves[name];
          quiet.delete(name);
        }, SAVED_SHOWN_MS),
      );
    }
  }

  /** Sends one instant field: its newest value, once more after a 412 unless it clashes. */
  async function saveField(key: keyof F & string): Promise<boolean> {
    const instant = options.instant;
    if (!instant) return false;
    // The other change to this field is open: the conflict note asks first.
    if (conflictFields.value.includes(key)) {
      asked.value += 1;
      return false;
    }
    tell(key, { status: "saving" });
    return serial(async () => {
      for (let attempt = 0; ; attempt += 1) {
        // The answer of the save before has reached the form (`follow` runs on the next tick).
        await nextTick();
        if (same(form[key], base[key])) {
          // Taken back meanwhile, or already stored by the save before.
          tell(key, attempt === 0 ? null : { status: "saved" });
          return true;
        }
        try {
          await instant.send(key, copyOf(form[key]));
          await nextTick();
          tell(key, { status: "saved" });
          return true;
        } catch (error) {
          if (isVersionConflict(error) && attempt === 0) {
            await instant.reload();
            await nextTick();
            // Somebody else changed this very field: the conflict note offers both ways.
            if (conflictFields.value.includes(key)) {
              tell(key, null);
              return false;
            }
            continue;
          }
          tell(key, { status: "failed", message: instant.messageOf ? instant.messageOf(error) : t(errorMessageKey(error)) });
          return false;
        }
      }
    });
  }

  if (options.instant) {
    for (const key of options.instant.keys) {
      watch(
        () => JSON.stringify(form[key]),
        () => {
          // Filled from what is stored (load, realtime, discard): nothing to send.
          if (same(form[key], base[key])) {
            if (fieldSaves[key]?.status === "failed") tell(key, null);
            return;
          }
          void saveField(key);
        },
      );
    }
  }

  /**
   * Runs the save request. Returns its result, or null when it failed (`failure` or `conflict`
   * tells why) or was not sent because a conflict is open and the save didn't come through `keep`
   * (`asked`). `reload` fetches the stored content again after a 412. It waits for instant saves
   * still on their way, so `send` reads the version and the stored state they left.
   */
  async function submit<T>(
    send: () => Promise<T>,
    handlers: { reload: () => Promise<unknown>; messageOf?: (error: unknown) => string },
  ): Promise<T | null> {
    const confirmed = keeping;
    keeping = false;
    if (conflict.value && !confirmed) {
      asked.value += 1;
      return null;
    }
    busy.value = true;
    failure.value = "";
    conflict.value = false;
    saved.value = false;
    try {
      const result = await serial(async () => {
        await nextTick();
        const values = copyOf(form) as F;
        sent = Object.fromEntries(changedKeys().map((key) => [key, values[key]])) as Partial<Record<keyof F, unknown>>;
        const answer = await send();
        lastSent = values;
        return answer;
      });
      saved.value = true;
      // Sent on purpose ("keep my change"): the marks at the fields are settled.
      conflictFields.value = [];
      origins = {};
      // What failed to save at once went out with this save.
      for (const name of Object.keys(fieldSaves)) if (fieldSaves[name]?.status === "failed") tell(name, null);
      return result;
    } catch (error) {
      sent = {};
      if (isVersionConflict(error)) {
        conflict.value = true;
        await handlers.reload();
      } else {
        failure.value = handlers.messageOf ? handlers.messageOf(error) : t(errorMessageKey(error));
      }
      return null;
    } finally {
      busy.value = false;
    }
  }

  /** "Keep my change": runs the page's save, which may now send over the open conflict. */
  function keep<T>(save: () => T): T {
    keeping = true;
    const result = save();
    // A save that returns before sending (nothing changed, invalid input) leaves no permission behind.
    void Promise.resolve(result).finally(() => {
      keeping = false;
    });
    return result;
  }

  return {
    form,
    /** The stored values the input is compared with. */
    base: () => base,
    failure,
    conflict,
    conflictFields,
    fieldSaves,
    asked,
    saved,
    busy,
    dirty,
    unsaved,
    changedKeys,
    discard,
    submit,
    keep,
  };
}
