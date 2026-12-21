import { gsap } from "../gsap";
import { spring } from "./spring";

const GLIDE_SECONDS = 0.5;
const gliding = new WeakMap<HTMLElement, number>();

type MarkerPlace = { x: number; y: number; width: number; height: number };
/** Where each marker is or is heading; a layout change that leaves this alone must not restart the glide. */
const headed = new WeakMap<HTMLElement, MarkerPlace>();
const same = (a: MarkerPlace | undefined, b: MarkerPlace) =>
  !!a && a.x === b.x && a.y === b.y && a.width === b.width && a.height === b.height;

/** Place of `target` inside `container`, free of any transform running around them. */
function placeIn(container: HTMLElement, target: HTMLElement): MarkerPlace | null {
  if (target.getClientRects().length === 0 || target.closest("[data-motion-leaving]")) return null;
  let x = 0;
  let y = 0;
  let current: HTMLElement | null = target;
  while (current && current !== container) {
    x += current.offsetLeft;
    y += current.offsetTop;
    current = current.offsetParent as HTMLElement | null;
  }
  return current ? { x, y, width: target.offsetWidth, height: target.offsetHeight } : null;
}

/**
 * Brings the marker to its target. `glide` for another target; otherwise the layout around it
 * changed and the marker follows at once, unless it is still on its way. Without a visible target
 * it fades.
 */
export function moveMarker(marker: HTMLElement, container: HTMLElement, target: HTMLElement | null, glide: boolean): void {
  const place = target && placeIn(container, target);
  const shown = marker.dataset.shown !== undefined;
  if (!place) {
    delete marker.dataset.shown;
    headed.delete(marker);
    gsap.to(marker, { opacity: 0, duration: 0.15, overwrite: "auto" });
    return;
  }
  if (shown && same(headed.get(marker), place)) return;
  headed.set(marker, place);
  marker.dataset.shown = "";
  if (!shown) {
    gsap.killTweensOf(marker);
    gsap.set(marker, place);
    gsap.to(marker, { opacity: 1, duration: 0.15 });
    return;
  }
  const now = performance.now();
  if (glide) gliding.set(marker, now + GLIDE_SECONDS * 1000);
  const left = ((gliding.get(marker) ?? 0) - now) / 1000;
  gsap.killTweensOf(marker);
  if (left <= 0) gsap.set(marker, { ...place, opacity: 1 });
  else gsap.to(marker, { ...place, opacity: 1, duration: glide ? GLIDE_SECONDS : Math.max(left, 0.12), ease: glide ? spring(0.22) : "power2.out" });
}
