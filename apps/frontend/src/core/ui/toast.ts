import { readonly, ref } from "vue";

export type ToastTone = "ok" | "info" | "danger";
export type ToastAction = { label: string; run: () => unknown };
/**
 * `progress` (0..1) shows a bar; `duration` `null` keeps the toast until it is updated or closed
 * (work under way).
 */
export type Toast = { id: number; message: string; tone: ToastTone; action?: ToastAction; progress?: number; duration: number | null };
export type ToastOptions = { tone?: ToastTone; action?: ToastAction; progress?: number; duration?: number | null };

/** How long a toast stays: longer with an action (time to reach "Rückgängig"). */
export const TOAST_DURATION_MS = 5000;
const TOAST_ACTION_DURATION_MS = 8000;
/** At most this many at once; the oldest goes first, toasts kept for work under way last. The same message again replaces the one shown. */
const MAX_TOASTS = 3;

const toasts = ref<Toast[]>([]);
let nextId = 1;

function toastOf(id: number, message: string, options: ToastOptions): Toast {
  const duration = options.duration === undefined ? (options.action ? TOAST_ACTION_DURATION_MS : TOAST_DURATION_MS) : options.duration;

  return {
    id,
    message,
    tone: options.tone ?? "ok",
    duration,
    ...(options.action ? { action: options.action } : {}),
    ...(options.progress !== undefined ? { progress: options.progress } : {}),
  };
}

function trimmed(list: Toast[]): Toast[] {
  const kept = [...list];

  while (kept.length > MAX_TOASTS) {
    const oldest = kept.findIndex((toast) => toast.duration !== null);
    kept.splice(oldest === -1 ? 0 : oldest, 1);
  }
  return kept;
}

/**
 * Short feedback after an action whose result has no place on the page (sent, archived, deleted),
 * optionally with one action ("Rückgängig", "Wiederherstellen"). One `ToastHost` in `App.vue` shows
 * them in a polite live region; hovering or focusing a toast holds it. Work running in the background
 * shows one toast with `progress` and `duration: null`, which `update` turns into its result.
 * Field errors and results that stay on the page are `InfoNote`s, not toasts.
 */
export function useToast() {
  function show(message: string, options: ToastOptions = {}): number {
    const toast = toastOf(nextId++, message, options);
    const others = toasts.value.filter((other) => other.action || other.duration === null || other.message !== message);
    toasts.value = trimmed([...others, toast]);
    return toast.id;
  }

  /** Replaces what a shown toast says, in place; false when it is gone (closed or timed out). */
  function update(id: number, message: string, options: ToastOptions = {}): boolean {
    const index = toasts.value.findIndex((toast) => toast.id === id);
    if (index === -1) return false;
    toasts.value = toasts.value.map((toast) => (toast.id === id ? toastOf(id, message, options) : toast));
    return true;
  }

  function dismiss(id: number): void {
    toasts.value = toasts.value.filter((toast) => toast.id !== id);
  }

  return { toasts: readonly(toasts), show, update, dismiss };
}
