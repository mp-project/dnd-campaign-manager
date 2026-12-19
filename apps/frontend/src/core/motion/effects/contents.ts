import { partsOf, play, rowsIn } from "./runs";
import { spring } from "./spring";

/** Until when a page change still moves; content arriving meanwhile joins in. */
let pageUntil = 0;
const PAGE_MS = 450;

const children = (element: Element): Element[] => [...element.children].filter((child) => !child.classList.contains("frame-corner"));

function rise(parts: HTMLElement[], distance: number): void {
  const rows = rowsIn(parts);
  play([...parts, ...rows], (timeline) => {
    timeline
      .fromTo(parts, { opacity: 0 }, { opacity: 1, duration: 0.16, ease: "none" }, 0)
      .fromTo(parts, { y: distance }, { y: 0, duration: 0.46, ease: spring(0.1), stagger: 0.025 }, 0);
    if (rows.length > 0) {
      timeline
        .fromTo(rows, { opacity: 0 }, { opacity: 1, duration: 0.2, ease: "none", stagger: 0.03 }, 0.05)
        .fromTo(rows, { y: 14 }, { y: 0, duration: 0.4, ease: spring(0.08), stagger: 0.03 }, 0.05);
    }
  });
}

/**
 * A new page in the shell. `still` for pages that measure their surface while they open (maps,
 * canvases): they only fade.
 */
export function page(container: HTMLElement, { still = false } = {}): void {
  pageUntil = performance.now() + PAGE_MS;
  const parts = partsOf(children(container));
  if (!still) return rise(parts, 16);
  play(parts, (timeline) => {
    timeline.fromTo(parts, { opacity: 0 }, { opacity: 1, duration: 0.22, ease: "none" });
  });
}

/** A public page only fades: its sections have their own scroll effects, which measure positions. */
export function publicPage(container: HTMLElement): void {
  const main = container.querySelector<HTMLElement>("main");
  if (!main) return;
  play([main], (timeline) => {
    timeline.fromTo(main, { opacity: 0 }, { opacity: 1, duration: 0.28, ease: "power1.out" });
  });
}

/** What stands below a tab strip comes from the side the new tab lies on. */
export function tab(panels: Iterable<Element>, direction: 1 | -1): void {
  const parts = partsOf(panels);
  const sideways = parts[0]?.closest("#main") != null;
  play(parts, (timeline) => {
    timeline
      .fromTo(parts, { opacity: 0 }, { opacity: 1, duration: 0.16, ease: "none" }, 0)
      .fromTo(parts, sideways ? { x: direction * 32 } : { y: 10 }, { x: 0, y: 0, duration: 0.45, ease: spring(0.1) }, 0);
  });
}

/** Another section of an editor: its fields come from above or below, as the section list runs. */
export function section(body: HTMLElement, direction: 1 | -1): void {
  const parts = partsOf(body.children);
  play(parts, (timeline) => {
    timeline
      .fromTo(parts, { opacity: 0 }, { opacity: 1, duration: 0.2, ease: "none", stagger: 0.03 }, 0)
      .fromTo(parts, { y: direction * 18 }, { y: 0, duration: 0.42, ease: spring(0.1), stagger: 0.03 }, 0);
  });
}

/**
 * Placeholders giving way to the content. Taken before the change; the returned function runs after
 * it: the placeholders (no longer part of the page) fade out above the content that rises in the same
 * place. What is new is told by comparing the parent's children, so the content needs no wrapper.
 */
export function swapSkeleton(skeleton: HTMLElement, { shown }: { shown: boolean }): () => void {
  const parent = skeleton.parentElement;
  const before = new Set(parent ? [...parent.children] : []);
  const frame = skeleton.offsetParent instanceof HTMLElement ? skeleton.offsetParent : null;
  const box = skeleton.getBoundingClientRect();
  const around = frame?.getBoundingClientRect();
  const seen = shown && box.height > 0;

  return () => {
    if (!parent?.isConnected) return;
    const fresh = [...parent.children].filter((child) => !before.has(child));
    if (!seen && performance.now() > pageUntil) return;
    if (seen && frame?.isConnected && around && !skeleton.isConnected) {
      const ghost = document.createElement("div");
      ghost.setAttribute("aria-hidden", "true");
      ghost.inert = true;
      ghost.className = "motion-ghost";
      Object.assign(ghost.style, {
        left: `${box.left - around.left - frame.clientLeft + frame.scrollLeft}px`,
        top: `${box.top - around.top - frame.clientTop + frame.scrollTop}px`,
        width: `${box.width}px`,
        height: `${Math.min(box.height, Math.max(0, frame.scrollHeight - (box.top - around.top) - frame.scrollTop))}px`,
      });
      ghost.append(skeleton);
      frame.append(ghost);
      play(
        [ghost],
        (timeline) => {
          timeline.fromTo(ghost, { opacity: 1 }, { opacity: 0, duration: 0.22, ease: "none" });
        },
        () => ghost.remove(),
      );
    }
    rise(partsOf(fresh), 12);
  };
}

/** Placeholders appearing after the first moment of waiting. */
export function showSkeleton(skeleton: HTMLElement): void {
  play([skeleton], (timeline) => {
    timeline.fromTo(skeleton, { opacity: 0 }, { opacity: 1, duration: 0.25, ease: "none" });
  });
}
