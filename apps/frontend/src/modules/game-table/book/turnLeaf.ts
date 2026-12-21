import { gsap } from "@/core/motion/gsap";
import { pictureOf } from "@/core/motion/stillPicture";

const DURATION = 0.75;

function box(style: Partial<CSSStyleDeclaration>): HTMLElement {
  const element = document.createElement("div");
  Object.assign(element.style, { position: "absolute", top: "0", height: "100%", overflow: "hidden", ...style });
  return element;
}

/** The left, right or whole part of a picture as wide as the book. */
function part(picture: HTMLElement, side: "left" | "right" | "whole", width: number, style: Partial<CSSStyleDeclaration>): HTMLElement {
  const half = side === "whole" ? width : width / 2;
  const element = box({ width: `${half}px`, ...style });
  const inner = picture.cloneNode(true) as HTMLElement;
  Object.assign(inner.style, { position: "absolute", top: "0", left: side === "right" ? `${-half}px` : "0", width: `${width}px`, height: "100%" });
  element.append(inner);
  return element;
}

const SHADE = "linear-gradient(90deg, color-mix(in srgb, var(--color-navy-950) 40%, transparent), transparent 70%)";

function leafOf(front: HTMLElement, back: HTMLElement | null, style: Partial<CSSStyleDeclaration>): { leaf: HTMLElement; shades: HTMLElement[] } {
  const leaf = box({ overflow: "visible", transformStyle: "preserve-3d", ...style });
  const faces = back ? [front, back] : [front];
  const shades = faces.map((face, index) => {
    const shade = box({ inset: "0", background: SHADE, opacity: "0", ...(index === 1 ? { scale: "-1 1" } : {}) });
    Object.assign(face.style, { backfaceVisibility: "hidden", left: "0", ...(index === 1 ? { transform: "rotateY(180deg)" } : {}) });
    face.append(shade);
    return shade;
  });
  leaf.append(...faces);
  return { leaf, shades };
}

/**
 * Turns a leaf over the spine: `before` and `paper` (the pages as they are now, underneath) show the
 * book before and after. With two pages the leaf carries the old page on its front and the new one
 * on its back; with one it lifts off at the left edge. Cleans up after itself, also when cut short
 * (`progress(1)`).
 */
export function turnLeaf(stage: HTMLElement, before: HTMLElement, paper: HTMLElement, options: { forward: boolean; perSpread: 1 | 2 }): gsap.core.Timeline {
  const { forward, perSpread } = options;
  const width = paper.offsetWidth;
  const after = pictureOf(paper);
  const layer = box({ inset: "0", overflow: "visible", perspective: "2400px", pointerEvents: "none", zIndex: "5" });
  layer.inert = true;
  layer.setAttribute("aria-hidden", "true");

  let turned: ReturnType<typeof leafOf>;
  let [from, to] = [0, forward ? -180 : 180];
  if (perSpread === 2) {
    layer.append(part(before, forward ? "left" : "right", width, forward ? { left: "0" } : { left: "50%" }));
    const front = part(before, forward ? "right" : "left", width, {});
    const back = part(after, forward ? "left" : "right", width, {});
    turned = leafOf(front, back, { left: forward ? "50%" : "0", width: "50%", transformOrigin: forward ? "left center" : "right center" });
  } else {
    if (!forward) layer.append(part(before, "whole", width, { left: "0" }));
    [from, to] = forward ? [0, -100] : [-100, 0];
    turned = leafOf(part(forward ? before : after, "whole", width, {}), null, { left: "0", width: "100%", transformOrigin: "left center" });
  }
  layer.append(turned.leaf);
  stage.append(layer);

  return gsap
    .timeline({ onComplete: () => layer.remove() })
    .fromTo(turned.leaf, { rotationY: from }, { rotationY: to, duration: DURATION, ease: "power1.inOut" }, 0)
    .to(turned.shades, { opacity: 1, duration: DURATION / 2, ease: "power1.in", yoyo: true, repeat: 1 }, 0);
}
