import { reactive, watch } from "vue";

import { isApiError } from "@/core/api/errors";

/** Limits of the API (`StorylinesTable`), checked at the field before sending. */
export const LIMITS = {
  name: 200,
  summary: 500,
  description: 50_000,
  gmNotes: 20_000,
  acts: 20,
  actTitle: 120,
  actSummary: 500,
  routes: 12,
  routeName: 60,
  routeDescription: 200,
  connections: 300,
  connectionNote: 200,
  sectionText: 20_000,
  outcomes: 10,
  outcomeLabel: 80,
  steps: 30,
  stepTitle: 120,
  stepDescription: 2_000,
  stepDuration: 1_440,
  effects: 20,
  effectNote: 200,
  effectQuantity: 999,
  variants: 10,
  variantLabel: 80,
} as const;

export type Issue = { key: string; params?: Record<string, number> };

/** One issue the API names: where (as its path) and what (its code, if any), with what the graph check adds. */
export type ApiIssue = { path: string[]; code: string; sectionId?: string; connectionKey?: string };

/** The issues of a refused write (400 validation or 409 rule), empty for anything else. */
export function apiIssuesOf(error: unknown): ApiIssue[] {
  if (!isApiError(error)) return [];
  const details = error.details as { issues?: unknown } | unknown[] | null | undefined;
  const issues = Array.isArray(details) ? details : Array.isArray((details as { issues?: unknown })?.issues) ? (details as { issues: unknown[] }).issues : [];
  return (issues as Array<Record<string, unknown>>).map((issue) => ({
    path:
      typeof issue.instancePath === "string" ? issue.instancePath.split("/").slice(1) : Array.isArray(issue.path) ? issue.path.map(String) : [],
    code: typeof issue.code === "string" ? issue.code : "",
    ...(typeof issue.sectionId === "string" ? { sectionId: issue.sectionId } : {}),
    ...(typeof issue.connectionKey === "string" ? { connectionKey: issue.connectionKey } : {}),
  }));
}

/** The codes of the API's rules that have a text of their own (`storylines.editor.errors.<code>`). */
export const RULE_CODES = [
  "REFERENCE_MISSING",
  "REFERENCE_ARCHIVED",
  "CONNECTION_SECTION_MISSING",
  "CONNECTION_SECTION_ARCHIVED",
  "CONNECTION_FROM_END",
  "OUTCOME_MISSING",
  "ACT_MISSING",
  "START_TWICE",
  "LINEAR_OUTCOMES",
  "LINEAR_CONNECTIONS",
  "ROUTE_MISSING",
  "EFFECT_OUTCOME_MISSING",
  "FLAG_MISSING",
  "REFERENCE_UNAVAILABLE",
  "STORYLINE_ARCHIVED",
  "CONDITION_SECTION_MISSING",
  "CONDITION_SECTION_ARCHIVED",
  "CONNECTION_SIDE",
  "NEXT_STORYLINE_SELF",
] as const;

/** A whole number typed as text: null when empty, NaN when it is none. */
export function wholeOf(value: string): number | null {
  const typed = value.trim();
  if (!typed) return null;
  return /^\d+$/.test(typed) ? Number(typed) : Number.NaN;
}

export const trimmed = (value: string) => value.trim() || null;
export const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
export const tooLong = (value: string | null, max: number): Issue | null =>
  (value ?? "").length > max ? { key: "tooLong", params: { max } } : null;
export const tooMany = (rows: readonly unknown[], max: number): Issue | null => (rows.length > max ? { key: "tooMany", params: { max } } : null);

/** Moves the row at `index` one place up or down. */
export function moved<T>(rows: readonly T[], index: number, by: -1 | 1): T[] {
  const next = [...rows];
  const [row] = next.splice(index, 1);
  if (row === undefined) return next;
  next.splice(index + by, 0, row);
  return next;
}

/**
 * Messages at fields by path: a message goes once its field's value changes (read through
 * `valueAt`), the next save checks everything again.
 */
export function useFieldErrors(valueAt: (path: string) => unknown, watched: () => unknown) {
  const errors = reactive<Record<string, string>>({});
  const markedValues = new Map<string, string>();

  watch(
    () => JSON.stringify(watched()),
    () => {
      for (const [path, value] of markedValues) {
        if (JSON.stringify(valueAt(path)) === value) continue;
        delete errors[path];
        markedValues.delete(path);
      }
    },
  );

  return {
    errors,
    mark(path: string, message: string): void {
      if (errors[path]) return;
      errors[path] = message;
      markedValues.set(path, JSON.stringify(valueAt(path)));
    },
    clear(): void {
      for (const path of Object.keys(errors)) delete errors[path];
      markedValues.clear();
    },
  };
}
