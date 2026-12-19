import { gsap } from "../gsap";
import { inView, isPhone, play } from "./runs";
import { spring } from "./spring";

type Place = { left: number; top: number; width: number; height: number };
const MAX_ITEMS = 80;

function placesOf(items: readonly HTMLElement[]): Map<HTMLElement, Place> {
  return new Map(
    items
      .filter((item) => item.getClientRects().length > 0)
      .map((item) => {
        const { left, top, width, height } = item.getBoundingClientRect();
        return [item, { left, top, width, height }];
      }),
  );
}

function glideFrom(places: Map<HTMLElement, Place>): void {
  const moved = [...places].flatMap(([item, from]) => {
    if (!item.isConnected || item.getClientRects().length === 0) return [];
    const to = item.getBoundingClientRect();
    const x = from.left - to.left;
    const y = from.top - to.top;
    return Math.abs(x) < 0.5 && Math.abs(y) < 0.5 ? [] : [{ item, x, y }];
  });
  for (const { item, x, y } of moved) {
    play([item], (timeline) => {
      timeline.fromTo(item, { x, y }, { x: 0, y: 0, duration: 0.5, ease: spring(0.16) });
    });
  }
}

/** Runs `change` and lets the items glide from where they were to where they are then. */
export function reflow(items: readonly HTMLElement[], change: () => void): void {
  const places = placesOf(items);
  change();
  glideFrom(places);
}

/** A removed row, laid over its old place until it has left to the side. */
function leaveRow(row: HTMLElement, place: Place, cells: number[], container: HTMLElement): void {
  const around = container.getBoundingClientRect();
  const ghost = row.cloneNode(true) as HTMLElement;
  ghost.setAttribute("aria-hidden", "true");
  ghost.inert = true;
  ghost.classList.add("motion-ghost");
  Object.assign(ghost.style, {
    display: row.tagName === "TR" ? "table" : "block",
    left: `${place.left - around.left - container.clientLeft + container.scrollLeft}px`,
    top: `${place.top - around.top - container.clientTop + container.scrollTop}px`,
    width: `${place.width}px`,
    height: `${place.height}px`,
  });
  [...ghost.children].forEach((cell, index) => {
    if (row.tagName === "TR" && cell instanceof HTMLElement) cell.style.width = `${cells[index]}px`;
  });
  (row.tagName === "TR" ? (container.querySelector("tbody") ?? container) : container).append(ghost);
  gsap.to(ghost, { opacity: 0, x: -40, duration: 0.24, ease: "power2.in", onComplete: () => ghost.remove() });
}

/**
 * A list about to change. The returned function runs after the change: what stayed glides to its new
 * place, what is new comes in, what is gone leaves to the side. A list that became mostly another
 * one (next page, another filter) simply shows.
 */
export function captureList(container: HTMLElement, items: readonly HTMLElement[]): (after: readonly HTMLElement[]) => void {
  if (items.length > MAX_ITEMS) return () => {};
  const places = placesOf(items);
  const cells = new Map(items.map((item) => [item, [...item.children].map((cell) => (cell as HTMLElement).offsetWidth)]));

  return (after) => {
    if (!container.isConnected) return;
    const kept = after.filter((item) => places.has(item));
    const fresh = after.filter((item) => !places.has(item) && inView(item));
    const gone = [...places.keys()].filter((item) => !after.includes(item));
    if (kept.length < fresh.length + gone.length) return;
    for (const item of gone) leaveRow(item, places.get(item)!, cells.get(item)!, container);
    glideFrom(new Map(kept.map((item) => [item, places.get(item)!])));
    for (const item of fresh) {
      play([item], (timeline) => {
        timeline
          .fromTo(item, { opacity: 0 }, { opacity: 1, duration: 0.25, ease: "none" }, 0)
          .fromTo(item, { x: -24 }, { x: 0, duration: 0.5, ease: spring(0.2) }, 0);
      });
    }
  };
}

/** A golden shimmer once over something just stored. */
export function shimmer(item: HTMLElement, container: HTMLElement): void {
  if (!inView(item)) return;
  const around = container.getBoundingClientRect();
  const box = item.getBoundingClientRect();
  const layer = document.createElement("div");
  layer.className = "motion-shimmer";
  layer.setAttribute("aria-hidden", "true");
  const light = document.createElement("i");
  layer.append(light);
  Object.assign(layer.style, {
    left: `${box.left - around.left - container.clientLeft + container.scrollLeft}px`,
    top: `${box.top - around.top - container.clientTop + container.scrollTop}px`,
    width: `${box.width}px`,
    height: `${box.height}px`,
  });
  container.append(layer);
  gsap
    .timeline({ delay: 0.15, onComplete: () => layer.remove() })
    .fromTo(layer, { opacity: 0 }, { opacity: 1, duration: 0.15, ease: "none" }, 0)
    .fromTo(light, { xPercent: -110 }, { xPercent: 330, duration: 0.9, ease: "power2.inOut" }, 0)
    .to(layer, { opacity: 0, duration: 0.7, ease: "power1.in" }, 0.75);
}

/** Letters falling into their place. */
export function dropLetters(letters: readonly HTMLElement[]): void {
  letters.filter(inView).forEach((letter, index) => {
    play([letter], (timeline) => {
      timeline
        .fromTo(letter, { opacity: 0 }, { opacity: 1, duration: 0.12, ease: "none" }, index * 0.06)
        .fromTo(letter, { y: isPhone() ? -50 : -80, rotation: -20 }, { y: 0, rotation: 0, duration: 0.8, ease: spring(0.42) }, index * 0.06);
    });
  });
}

/** A number that changed rolls in. */
export function count(element: HTMLElement): void {
  play([element], (timeline) => {
    timeline
      .fromTo(element, { opacity: 0 }, { opacity: 1, duration: 0.12, ease: "none" }, 0)
      .fromTo(element, { yPercent: 80, scale: 1.5 }, { yPercent: 0, scale: 1, duration: 0.55, ease: spring(0.4) }, 0);
  });
}
