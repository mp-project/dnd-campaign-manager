/** A dialog opening later than this after the click (a slow chunk) no longer belongs to it. */
const MAX_AGE_MS = 1500;
/** An element larger than this share of the window is no place something grows out of. */
const MAX_SHARE = 0.5;

let last: { element: HTMLElement; at: number } | null = null;

function placeOf(target: Element): HTMLElement | null {
  const control = target.closest<HTMLElement>("a, button, [role=button]");
  const block = target.closest<HTMLElement>("tr, [data-motion-rows] > *, article, .card, [data-motion-origin]");
  if (!block) return control;
  const { width, height } = block.getBoundingClientRect();
  return width * height > window.innerWidth * window.innerHeight * MAX_SHARE ? control : block;
}

/**
 * Remembers what was clicked last, so a dialog can grow out of its row or card without its opener
 * knowing about it. A click in a menu keeps the place the menu was opened at.
 */
export function watchOrigin(): void {
  document.addEventListener(
    "click",
    (event) => {
      if (!(event.target instanceof Element)) return;
      if (event.target.closest("[role=menu]")) {
        if (last) last.at = performance.now();
        return;
      }
      const element = placeOf(event.target);
      last = element ? { element, at: performance.now() } : null;
    },
    true,
  );
}

export function clickedOrigin(): HTMLElement | null {
  return last && performance.now() - last.at < MAX_AGE_MS ? last.element : null;
}
