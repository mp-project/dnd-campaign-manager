/**
 * Which sections of a page with tabs hold input that isn't stored, so `TabNav` can mark their tab:
 * `unsaved` (changed here and not saved yet) or `conflict` (somebody else changed the same while
 * it was being typed in; saving overwrites one of the two). The page with the tabs calls
 * `provideUnsavedMarks()`; below it every `useLeaveGuard` reports `unsaved` and every
 * `useVersionedForm` reports `conflict`, under the name of the route the section was opened on (the
 * tab's route). `TabNav` asks by the name its tab's `to` resolves to; a conflict wins over unsaved
 * input. Without a provider nothing is reported.
 */
import { getCurrentInstance, inject, type InjectionKey, onBeforeUnmount, provide, reactive } from "vue";
import { useRoute } from "vue-router";

export type UnsavedMark = "unsaved" | "conflict";

type UnsavedMarks = {
  /** The mark of the sections opened on this route, or null when all is stored. */
  markOf: (routeName: string) => UnsavedMark | null;
  register: (routeName: string, mark: () => UnsavedMark | null) => () => void;
};

const UNSAVED_MARKS: InjectionKey<UnsavedMarks> = Symbol("unsavedMarks");

export function provideUnsavedMarks(): void {
  const sections = reactive(new Map<number, { routeName: string; mark: () => UnsavedMark | null }>());
  let next = 0;
  provide(UNSAVED_MARKS, {
    markOf(routeName) {
      const marks = [...sections.values()].filter((entry) => entry.routeName === routeName).map((entry) => entry.mark());
      return marks.includes("conflict") ? "conflict" : marks.includes("unsaved") ? "unsaved" : null;
    },
    register(routeName, mark) {
      const id = (next += 1);
      sections.set(id, { routeName, mark });
      return () => sections.delete(id);
    },
  });
}

/** For `TabNav`: the marks of the surrounding page, or null. */
export function useUnsavedMarks(): UnsavedMarks | null {
  return inject(UNSAVED_MARKS, null);
}

/** Reports this section's state to the surrounding page's tabs (only inside a component). */
export function reportUnsaved(mark: () => UnsavedMark | null): void {
  if (!getCurrentInstance()) return;
  const marks = inject(UNSAVED_MARKS, null);
  if (!marks) return;
  const routeName = useRoute().name;
  if (typeof routeName !== "string") return;
  onBeforeUnmount(marks.register(routeName, mark));
}
