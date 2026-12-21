import { gsap } from "../gsap";
import { spring } from "./spring";

export type Fold = { turn: (collapsed: boolean) => void };

const NARROW = "4.75rem";

/**
 * Folds the sidebar to its symbols and back on one timeline whose progress is moved, so the toggle
 * turns it around at any moment and both ways start at once. It plays on the expanded markup:
 * symbols stay where they are, labels fade, what only the wide sidebar has loses its height.
 * `onDone` tells the state to render. Width and height are animated on purpose: the work surface
 * beside it has to give way.
 */
export function fold(aside: HTMLElement, collapsed: boolean, onDone: (collapsed: boolean) => void): Fold {
  const wide = getComputedStyle(aside).getPropertyValue("--sidebar-width").trim() || "17.25rem";
  const all = <T extends HTMLElement>(selector: string) => [...aside.querySelectorAll<T>(selector)];
  const labels = all('.nav-label, .eyebrow, [data-fold="fade"], [data-fold="away"]');
  const away = all('.eyebrow, [data-fold="away"]');
  const entries = all(".nav-sub");
  const closed = all("[data-fold-group]").filter((list) => list.style.display === "none");
  const symbol = all('[data-fold="symbol"]');
  const duration = 0.5;
  const ease = "none";

  for (const list of closed) list.style.display = "";
  const timeline = gsap
    .timeline({ paused: true })
    .set([...labels, ...closed], { whiteSpace: "nowrap" }, 0)
    .set([...away, ...closed], { overflow: "hidden" }, 0)
    .fromTo(aside, { width: wide }, { width: NARROW, duration, ease }, 0)
    .fromTo(labels, { opacity: 1 }, { opacity: 0, duration: 0.2, ease: "none" }, 0)
    .to(away, { height: 0, paddingTop: 0, paddingBottom: 0, marginTop: 0, marginBottom: 0, duration, ease }, 0)
    .to(entries, { paddingLeft: "1.75rem", marginLeft: 0, duration, ease }, 0)
    .fromTo(closed, { height: 0 }, { height: "auto", duration, ease }, 0);
  if (symbol.length > 0) {
    timeline.fromTo(symbol, { opacity: 0, scale: 0.7 }, { opacity: 1, scale: 1, duration: 0.3, ease: spring(0.3) }, 0.14);
  }

  let run: gsap.core.Tween | undefined;
  function head(state: boolean): void {
    run?.kill();
    run = gsap.to(timeline, {
      progress: state ? 1 : 0,
      duration,
      ease: spring(0),
      onComplete: () =>
        queueMicrotask(() => {
          timeline.revert();
          for (const list of closed) list.style.display = "none";
          onDone(state);
        }),
    });
  }
  timeline.progress(collapsed ? 0 : 1);
  head(collapsed);
  return { turn: head };
}
