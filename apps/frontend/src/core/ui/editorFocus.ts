import type { InjectionKey } from "vue";

/**
 * Opening an editor with one field focused and selected (a fresh copy opens with its name ready to
 * change): the page navigating there passes `focusFieldState("name")` as the route's `state`;
 * `EditorDrawer` reads it and focuses the `FormField` of that `name` once the form shows it.
 */
const STATE_KEY = "editorFocus";

export function focusFieldState(field = "name"): Record<string, string> {
  return { [STATE_KEY]: field };
}

/** The field the navigation asked to focus, once: it is forgotten so reloading doesn't repeat it. */
export function takeRequestedFieldFocus(): string | null {
  const state = window.history.state as Record<string, unknown> | null;
  const field = state?.[STATE_KEY];
  if (typeof field !== "string") return null;
  window.history.replaceState({ ...state, [STATE_KEY]: null }, "");
  return field;
}

/** Provided by `EditorDrawer`: a `FormField` with a `name` reports its input when it appears. */
export const EDITOR_FIELD_FOCUS: InjectionKey<(name: string, input: () => HTMLElement | null) => void> = Symbol("editorFieldFocus");
