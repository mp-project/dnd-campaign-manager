/**
 * One stack for everything that lies over the page (editor drawers, dialogs, the value editor).
 *
 * - Escape reaches only the top overlay, and only when nothing inside handled it first: a popup
 *   that closes on Escape (mention suggestions, a dropdown, a picker) calls `preventDefault`, and
 *   the stack then leaves the overlays alone. So Escape in the mention popup closes the popup,
 *   not the editor around it, and Escape in a dialog over a drawer closes only the dialog.
 * - A modal overlay keeps Tab inside itself and makes the rest of the page `inert` (no focus, no
 *   clicks, hidden from screen readers) until it closes or another overlay opens over it. Hosts
 *   marked `data-overlay-keep` (the toasts) stay usable, so an action's "Rückgängig" works from a dialog.
 * - An overlay that takes `onOutsideClick` hears a click beside it: on its backdrop (marked
 *   `data-overlay-backdrop`) or on the page it made inert (sidebar, top bar). A browser hands a
 *   click on inert content to the nearest element that isn't inert, an ancestor of the overlay;
 *   popups opened over it (a dropdown, a toast) are neither inert nor its ancestors, so clicks
 *   there don't count.
 *
 * Components register with `useOverlay` while they are open; one listener per event serves all.
 */
import { getCurrentInstance, nextTick, onBeforeUnmount, onScopeDispose, watch } from "vue";

export type OverlayOptions = {
  /** The overlay's own element: focus stays in it, everything around it becomes inert. */
  element: () => HTMLElement | null | undefined;
  /** Escape with nothing else handling it. The overlay decides (e.g. ignores it while busy). */
  onEscape: () => void;
  /** Modal overlays trap focus and make the rest inert; a popover (the value editor) doesn't. */
  modal?: boolean;
  /** Whether it is open now; without it the overlay counts as open while its component lives. */
  open?: () => boolean;
  /** A click beside the top overlay (pressed and released there, see the module comment). */
  onOutsideClick?: () => void;
};

type Entry = { options: OverlayOptions };

const stack: Entry[] = [];
/** Elements this module made inert, to be given back exactly. */
const madeInert = new Set<Element>();

const TABBABLE = [
  "a[href]",
  "button:not([disabled])",
  "input:not([disabled]):not([type=hidden])",
  "select:not([disabled])",
  "textarea:not([disabled])",
  "[tabindex]:not([tabindex='-1'])",
  "[contenteditable='true']",
].join(",");

function topModalIndex(): number {
  for (let index = stack.length - 1; index >= 0; index -= 1) {
    if (stack[index]!.options.modal !== false) return index;
  }
  return -1;
}

function releaseInert(): void {
  for (const element of madeInert) element.removeAttribute("inert");
  madeInert.clear();
}

/**
 * Everything beside the path from the top modal overlay up to <body> becomes inert, except
 * popovers opened over it (the value editor), which live elsewhere in the document.
 */
function applyInert(): void {
  releaseInert();
  const index = topModalIndex();
  let current: Element | null | undefined = index >= 0 ? stack[index]!.options.element() : null;
  const above = stack
    .slice(index + 1)
    .map((entry) => entry.options.element())
    .filter((element): element is HTMLElement => !!element);
  while (current && current !== document.body && current.parentElement) {
    for (const sibling of current.parentElement.children) {
      if (sibling === current || sibling.hasAttribute("inert") || sibling.tagName === "SCRIPT") continue;
      // Hosts that stay usable over every overlay (toasts with their "Rückgängig").
      if (sibling.hasAttribute("data-overlay-keep")) continue;
      if (above.some((element) => sibling.contains(element))) continue;
      sibling.setAttribute("inert", "");
      madeInert.add(sibling);
    }
    current = current.parentElement;
  }
}

function visible(element: HTMLElement): boolean {
  if (element.closest("[hidden], [inert]")) return false;
  // jsdom has no layout; there every element counts as visible.
  return typeof element.checkVisibility === "function" ? element.checkVisibility() : true;
}

function tabbables(root: HTMLElement): HTMLElement[] {
  return [...root.querySelectorAll<HTMLElement>(TABBABLE)].filter(visible);
}

function trapTab(event: KeyboardEvent, root: HTMLElement): void {
  const items = tabbables(root);
  if (items.length === 0) {
    event.preventDefault();
    root.focus({ preventScroll: true });
    return;
  }
  const first = items[0]!;
  const last = items[items.length - 1]!;
  const active = document.activeElement as HTMLElement | null;
  const inside = !!active && root.contains(active);
  if (event.shiftKey && (!inside || active === first || active === root)) {
    event.preventDefault();
    last.focus();
  } else if (!event.shiftKey && (!inside || active === last)) {
    event.preventDefault();
    first.focus();
  }
}

function onKeydown(event: KeyboardEvent): void {
  const top = stack[stack.length - 1];
  if (!top) return;
  if (event.key === "Escape") {
    // Something inside (a popup, a picker) already used this Escape.
    if (event.defaultPrevented) return;
    event.preventDefault();
    top.options.onEscape();
  } else if (event.key === "Tab" && top.options.modal !== false) {
    // Only when the top overlay is modal; a popover over a drawer keeps the browser's order.
    const root = top.options.element();
    if (root) trapTab(event, root);
  }
}

/** Beside the overlay: its backdrop or the page around it, never inside it or a popup over it. */
function isBeside(target: EventTarget | null, root: HTMLElement): boolean {
  if (!(target instanceof Element) || root.contains(target)) return false;
  return target.contains(root) || target.closest("[inert], [data-overlay-backdrop]") !== null;
}

/** Where the last press began, so a text selection dragged out of the overlay doesn't close it. */
let pressedBeside = false;

function onPointerdown(event: PointerEvent): void {
  const top = stack[stack.length - 1];
  const root = top?.options.element();
  pressedBeside = !!top?.options.onOutsideClick && !!root && isBeside(event.target, root);
}

function onClick(event: MouseEvent): void {
  const top = stack[stack.length - 1];
  const root = top?.options.element();
  if (!pressedBeside || !top?.options.onOutsideClick || !root) return;
  pressedBeside = false;
  if (isBeside(event.target, root)) top.options.onOutsideClick();
}

function listen(on: boolean): void {
  if (on) {
    document.addEventListener("keydown", onKeydown);
    document.addEventListener("pointerdown", onPointerdown, true);
    document.addEventListener("click", onClick);
  } else {
    document.removeEventListener("keydown", onKeydown);
    document.removeEventListener("pointerdown", onPointerdown, true);
    document.removeEventListener("click", onClick);
  }
}

function push(entry: Entry): void {
  if (stack.length === 0) listen(true);
  stack.push(entry);
  // The element may only exist after the next render (v-if, Teleport, Transition).
  void nextTick(applyInert);
}

function remove(entry: Entry): void {
  const index = stack.indexOf(entry);
  if (index < 0) return;
  stack.splice(index, 1);
  if (stack.length === 0) listen(false);
  applyInert();
}

/** Registers the calling component's overlay while it is open (see the module comment). */
export function useOverlay(options: OverlayOptions): void {
  const entry: Entry = { options };
  const isOpen = options.open ?? (() => true);
  watch(
    isOpen,
    (open) => {
      if (open) push(entry);
      else remove(entry);
    },
    { immediate: true },
  );
  // In a component already before unmounting: its own onBeforeUnmount hooks (registered after
  // this call) give focus back to the page, which must not be inert any more by then.
  if (getCurrentInstance()) onBeforeUnmount(() => remove(entry));
  onScopeDispose(() => remove(entry));
}

/** Number of open overlays; for tests. */
export function openOverlayCount(): number {
  return stack.length;
}
