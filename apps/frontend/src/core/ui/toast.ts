import { readonly, ref } from "vue";

export type ToastTone = "ok" | "info" | "danger";
export type ToastAction = { label: string; run: () => unknown };
export type Toast = { id: number; message: string; tone: ToastTone; action?: ToastAction; duration: number };

/** How long a toast stays: longer with an action (time to reach "Rückgängig"). */
export const TOAST_DURATION_MS = 5000;
const TOAST_ACTION_DURATION_MS = 8000;
/** At most this many at once; the oldest goes first. The same message again replaces the one shown. */
const MAX_TOASTS = 3;

const toasts = ref<Toast[]>([]);
let nextId = 1;

/**
 * Short feedback after an action whose result has no place on the page (sent, archived, deleted),
 * optionally with one action ("Rückgängig", "Wiederherstellen"). One `ToastHost` in `App.vue` shows
 * them in a polite live region; hovering or focusing a toast holds it. Field errors and results that
 * stay on the page are `InfoNote`s, not toasts.
 */
export function useToast() {
  function show(message: string, options: { tone?: ToastTone; action?: ToastAction; duration?: number } = {}): number {
    const id = nextId++;
    const duration = options.duration ?? (options.action ? TOAST_ACTION_DURATION_MS : TOAST_DURATION_MS);
    const toast: Toast = { id, message, tone: options.tone ?? "ok", duration, ...(options.action ? { action: options.action } : {}) };
    const others = toasts.value.filter((other) => other.action || other.message !== message);
    toasts.value = [...others, toast].slice(-MAX_TOASTS);
    return id;
  }

  function dismiss(id: number): void {
    toasts.value = toasts.value.filter((toast) => toast.id !== id);
  }

  return { toasts: readonly(toasts), show, dismiss };
}
