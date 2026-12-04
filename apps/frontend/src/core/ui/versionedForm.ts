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
 */
import { computed, getCurrentInstance, type InjectionKey, provide, reactive, type Ref, ref, watch, type UnwrapRef } from "vue";

import { errorMessageKey, isVersionConflict } from "@/core/api/errors";
import { useAppI18n } from "@/core/i18n";

const jsonSame = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
/**
 * A copy that shares nothing: the form mutates nested values in place (a switch inside a group),
 * which must not change the stored state it is compared with. Form values are plain JSON data.
 */
const copyOf = <T>(value: T): T => (typeof value === "object" && value !== null ? (JSON.parse(JSON.stringify(value)) as T) : value);

/**
 * What a versioned form tells the fields below it: a `FormField` with a `name` marks itself when
 * that name is among the conflicting fields, so no form wires the mark by hand.
 */
export type VersionedFormContext = { conflictFields: Readonly<Ref<string[]>> };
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
  // Every FormField with a `name` below the calling component finds its conflict mark here.
  if (getCurrentInstance()) provide(VERSIONED_FORM, { conflictFields });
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
    saved.value = false;
    asked.value = 0;
    filled.value += 1;
  }

  /**
   * Newer stored data: untouched fields follow, typed ones stay. When somebody else changed a
   * field that is being typed in too, that is a conflict right away: saving would otherwise send
   * the own input against the new version and overwrite the other change unseen.
   */
  function follow(): void {
    const stored = options.stored();
    const next = copyOf(current());
    const clashes: string[] = [];
    for (const key of Object.keys(next) as Array<keyof F>) {
      if (same(form[key], base[key])) write(key, next[key]);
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

  watch(() => options.key?.(), discard);
  watch(() => options.stored(), follow);
  watch(() => conflictFields.value.map((name) => JSON.stringify(form[name as keyof F])), settle);
  // Pages clear the marks themselves after saving; the start values go with them.
  watch(conflictFields, (names) => {
    if (names.length === 0) origins = {};
  });

  const dirty = computed(() => {
    void filled.value;
    return keys().some((key) => !same(form[key], base[key]));
  });
  watch(dirty, (isDirty) => {
    if (isDirty) saved.value = false;
  });
  /** Input that would be lost on leaving: changed and not just saved (a new one stays "dirty"). */
  const unsaved = computed(() => dirty.value && !saved.value);

  /** The keys whose input differs from what is stored. */
  function changedKeys(): Array<keyof F> {
    return keys().filter((key) => !same(form[key], base[key]));
  }

  /**
   * Runs the save request. Returns its result, or null when it failed (`failure` or `conflict`
   * tells why) or was not sent because a conflict is open and the save didn't come through `keep`
   * (`asked`). `reload` fetches the stored content again after a 412.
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
      const result = await send();
      saved.value = true;
      // Sent on purpose ("keep my change"): the marks at the fields are settled.
      conflictFields.value = [];
      origins = {};
      return result;
    } catch (error) {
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
