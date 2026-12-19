import { gsap } from "../gsap";

/** One running movement of some elements; `end` puts them at their own place at once. */
type Run = { end: () => void };

const running = new WeakMap<Element, Set<Run>>();

/** Ends what still moves these elements, so a new movement starts from their real styles. */
export function settle(targets: readonly Element[]): void {
  for (const target of targets) for (const run of [...(running.get(target) ?? [])]) run.end();
}

/**
 * Moves elements once and leaves nothing behind: afterwards (or when another movement takes over)
 * their inline styles are as before. Their own CSS transitions rest meanwhile, they would lag
 * behind every frame.
 */
export function play(targets: readonly HTMLElement[], build: (timeline: gsap.core.Timeline) => void, done?: () => void): void {
  if (targets.length === 0) {
    done?.();
    return;
  }
  settle(targets);
  const transitions = targets.map((target) => target.style.transition);
  for (const target of targets) target.style.transition = "none";

  let ended = false;
  const timeline = gsap.timeline({ onComplete: () => queueMicrotask(() => run.end()) });
  const run: Run = {
    end() {
      if (ended) return;
      ended = true;
      timeline.revert();
      targets.forEach((target, index) => {
        target.style.transition = transitions[index]!;
        running.get(target)?.delete(run);
      });
      done?.();
    },
  };
  for (const target of targets) {
    const runs = running.get(target) ?? new Set<Run>();
    runs.add(run);
    running.set(target, runs);
  }
  build(timeline);
}

export const isPhone = (): boolean => window.matchMedia("(max-width: 767px)").matches;

/** In the window and laid out; what can't be seen needs no movement. */
export function inView(element: Element): boolean {
  if (element.getClientRects().length === 0) return false;
  const { top, bottom } = element.getBoundingClientRect();
  return bottom > 0 && top < window.innerHeight;
}

const MAX_PARTS = 12;
const MAX_ROWS = 10;
const MAX_DEPTH = 5;
/** Never taken apart: their children are one picture or one line. */
const WHOLE = "p, h1, h2, h3, h4, a, button, label, table, svg, canvas, picture, [data-motion-whole]";

function movable(elements: Iterable<Element>): HTMLElement[] {
  return [...elements].filter((element): element is HTMLElement => {
    if (!(element instanceof HTMLElement) || !inView(element)) return false;
    const { position } = getComputedStyle(element);
    return position !== "absolute" && position !== "fixed";
  });
}

/**
 * The blocks a page or section consists of: wrappers with a single child are stepped into until
 * there are several blocks side by side or below each other.
 */
export function partsOf(elements: Iterable<Element>): HTMLElement[] {
  let parts = movable(elements);
  for (let depth = 0; depth < MAX_DEPTH && parts.length === 1; depth += 1) {
    const [only] = parts;
    if (only!.matches(WHOLE)) break;
    const inner = movable(only!.children);
    if (inner.length === 0) break;
    parts = inner;
  }
  return parts.slice(0, MAX_PARTS);
}

/** The rows of lists inside (`data-motion-rows` on their parent). */
export function rowsIn(parts: readonly HTMLElement[]): HTMLElement[] {
  return parts
    .flatMap((part) => {
      const lists = [...part.querySelectorAll("[data-motion-rows]")];
      if (part.matches("[data-motion-rows]")) lists.push(part);
      return lists;
    })
    .flatMap((list) => movable(list.children))
    .slice(0, MAX_ROWS);
}
