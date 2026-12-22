import { gsap } from "@/core/motion/gsap";
import { pictureOf } from "@/core/motion/stillPicture";

const DURATION = 0.8;
/** Strips the leaf bends in; more bend smoother but clone the page more often. */
const STRIPS = 6;
/** How far the free edge runs ahead of the spine at most, in degrees. */
const BEND = 38;

function box(style: Partial<CSSStyleDeclaration>): HTMLElement {
  const element = document.createElement("div");
  Object.assign(element.style, { position: "absolute", top: "0", height: "100%", overflow: "hidden", ...style });
  return element;
}

/** A slice `width` wide of a picture as wide as the book, starting `offset` from its left. */
function slice(picture: HTMLElement, offset: number, width: number, bookWidth: number, style: Partial<CSSStyleDeclaration> = {}): HTMLElement {
  const element = box({ width: `${width}px`, ...style });
  const inner = picture.cloneNode(true) as HTMLElement;
  Object.assign(inner.style, { position: "absolute", top: "0", left: `${-offset}px`, width: `${bookWidth}px`, height: "100%" });
  element.append(inner);
  return element;
}

const shade = (to: "left" | "right") => `linear-gradient(to ${to}, color-mix(in srgb, var(--color-navy-950) 55%, transparent), transparent)`;

/** A darkening laid over a face or a page, its strength set while the leaf turns. */
function shadow(background: string, style: Partial<CSSStyleDeclaration> = {}): HTMLElement {
  return box({ left: "0", width: "100%", background, opacity: "0", ...style });
}

interface Strip {
  element: HTMLElement;
  /** Darkenings of the front and, if there is one, the back face. */
  shades: { element: HTMLElement; back: boolean }[];
}

/**
 * The leaf as a chain of strips from the spine outwards, each hinged on the one before, so it can
 * bend. `faceAt(index, back)` gives a strip's face; `outwards` is the side the free edge lies on.
 */
function chain(count: number, width: number, outwards: "left" | "right", faceAt: (index: number, back: boolean) => HTMLElement | null): Strip[] {
  const strips: Strip[] = [];
  let parent: HTMLElement | null = null;
  for (let index = 0; index < count; index += 1) {
    const element = box({
      overflow: "visible",
      transformStyle: "preserve-3d",
      width: `${width}px`,
      transformOrigin: outwards === "right" ? "left center" : "right center",
      ...(parent ? { left: outwards === "right" ? `${width}px` : `${-width}px` } : {}),
    });
    const shades: Strip["shades"] = [];
    for (const back of [false, true]) {
      const face = faceAt(index, back);
      if (!face) continue;
      Object.assign(face.style, { left: "0", backfaceVisibility: "hidden", ...(back ? { transform: "rotateY(180deg)" } : {}) });
      const dark = shadow("none", { opacity: "1" });
      face.append(dark);
      shades.push({ element: dark, back });
      element.append(face);
    }
    parent?.append(element);
    strips.push({ element, shades });
    parent = element;
  }
  return strips;
}

/**
 * Turns a leaf over the spine: `before` and `paper` (the pages as they are now, underneath) show the
 * book before and after. With two pages the leaf carries the old page on its front and the new one
 * on its back; with one it lifts off at the left edge. The leaf bends while it turns (its free edge
 * leads, then settles), darkens where it faces away from the light and throws a shadow on the pages
 * under it. Cleans up after itself, also when cut short (`progress(1)`).
 */
export function turnLeaf(stage: HTMLElement, before: HTMLElement, paper: HTMLElement, options: { forward: boolean; perSpread: 1 | 2 }): gsap.core.Timeline {
  const { forward, perSpread } = options;
  const width = paper.offsetWidth;
  const half = width / 2;
  const after = pictureOf(paper);
  const layer = box({ inset: "0", overflow: "visible", perspective: "2400px", pointerEvents: "none", zIndex: "5" });
  layer.inert = true;
  layer.setAttribute("aria-hidden", "true");

  let strips: Strip[];
  let [from, to] = [0, forward ? -180 : 180];
  /** The free edge bends towards the turn over the spine, and away from the page when one lifts off alone. */
  const sign = forward || perSpread === 1 ? -1 : 1;
  /** Shadow on the page the leaf leaves (strong at first) and on the one it falls onto (strong at the end). */
  let leaving: HTMLElement;
  let landing: HTMLElement;

  if (perSpread === 2) {
    const strip = half / STRIPS;
    const still = slice(before, forward ? 0 : half, half, width, { left: forward ? "0" : "50%" });
    landing = shadow(shade(forward ? "left" : "right"), { left: forward ? "0" : "50%", width: "50%" });
    leaving = shadow(shade(forward ? "right" : "left"), { left: forward ? "50%" : "0", width: "50%" });
    layer.append(still, landing, leaving);
    strips = chain(STRIPS, strip, forward ? "right" : "left", (index, back) => {
      if (forward) return back ? slice(after, half - (index + 1) * strip, strip, width) : slice(before, half + index * strip, strip, width);
      return back ? slice(after, half + index * strip, strip, width) : slice(before, half - (index + 1) * strip, strip, width);
    });
    Object.assign(strips[0]!.element.style, forward ? { left: "50%" } : { left: `${half - strip}px` });
  } else {
    if (!forward) layer.append(slice(before, 0, width, width, { left: "0" }));
    [from, to] = forward ? [0, -100] : [-100, 0];
    const strip = width / STRIPS;
    const face = forward ? before : after;
    leaving = shadow(shade("right"));
    landing = leaving;
    layer.append(leaving);
    strips = chain(STRIPS, strip, "right", (index, back) => (back ? null : slice(face, index * strip, strip, width)));
    Object.assign(strips[0]!.element.style, { left: "0" });
  }
  layer.append(strips[0]!.element);
  stage.append(layer);

  const ease = gsap.parseEase("power1.inOut");
  const weights = strips.map((_, index) => index);
  const total = weights.reduce((sum, weight) => sum + weight, 0) || 1;
  const limit = Math.max(Math.abs(from), Math.abs(to));
  const outwards = perSpread === 1 || forward ? "right" : "left";
  const darkness = (amount: number) => `color-mix(in srgb, var(--color-navy-950) ${Math.round(amount * 100)}%, transparent)`;

  function render(progress: number): void {
    const eased = ease(progress);
    const angle = from + (to - from) * eased;
    const bend = Math.min(BEND * Math.sin(Math.PI * progress), Math.max(0, limit - Math.abs(angle)));
    let reached = 0;
    const lights = strips.map((strip, index) => {
      const turn = index === 0 ? angle : sign * bend * (weights[index]! / total);
      reached += turn;
      strip.element.style.transform = `rotateY(${turn}deg)`;
      return Math.abs(Math.sin((reached * Math.PI) / 180)) * 0.45;
    });
    strips.forEach((strip, index) => {
      const own = lights[index]!;
      const inner = (own + (lights[index - 1] ?? own)) / 2;
      const outer = (own + (lights[index + 1] ?? own)) / 2;
      for (const { element, back } of strip.shades) {
        const towards = (outwards === "right") !== back ? "right" : "left";
        element.style.background = `linear-gradient(to ${towards}, ${darkness(inner)}, ${darkness(outer)})`;
      }
    });
    if (landing === leaving) leaving.style.opacity = `${(forward ? 1 - eased : eased) * 0.6}`;
    else {
      leaving.style.opacity = `${(1 - eased) * 0.7}`;
      landing.style.opacity = `${eased * 0.6}`;
    }
  }

  const state = { progress: 0 };
  render(0);
  return gsap
    .timeline({ onComplete: () => layer.remove() })
    .to(state, { progress: 1, duration: DURATION, ease: "none", onUpdate: () => render(state.progress) }, 0);
}
