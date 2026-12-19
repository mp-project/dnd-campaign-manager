import { gsap } from "../gsap";
import { finishAround, markPulled, unmarkPulled } from "./presence";
import { settle } from "./runs";
import { spring } from "./spring";

export type DragOptions = {
  panel: HTMLElement;
  axis: "x" | "y";
  /** The way out: 1 right or down, -1 left or up, `both` for either side. */
  toward: 1 | -1 | "both";
  backdrop?: HTMLElement | null;
  /** Let go far or fast enough. If the panel stays open after all, it springs back. */
  onDismiss: () => void;
  onRelease?: () => void;
};

const START_PX = 8;
const FAST_PX_PER_MS = 0.6;
/** Time the owner has to close the panel before it springs back. */
const ANSWER_MS = 120;

/** Follows the finger from a `pointerdown` on; a mostly crosswise movement is left to scrolling. */
export function drag(down: PointerEvent, options: DragOptions): void {
  const { panel, axis, toward, backdrop, onDismiss, onRelease } = options;
  if (down.button !== 0) return;
  const size = axis === "x" ? panel.offsetWidth : panel.offsetHeight;
  const limit = Math.min(size * 0.3, 160);
  const at = (event: PointerEvent) => (axis === "x" ? event.clientX : event.clientY);
  let active = false;
  let offset = 0;
  let speed = 0;
  let last = at(down);
  let lastTime = down.timeStamp;

  function move(event: PointerEvent): void {
    if (event.pointerId !== down.pointerId) return;
    if (!active) {
      const along = Math.abs(at(event) - at(down));
      const across = axis === "x" ? Math.abs(event.clientY - down.clientY) : Math.abs(event.clientX - down.clientX);
      if (across > START_PX && across >= along) return stop();
      if (along < START_PX) return;
      active = true;
      finishAround(panel);
      settle([panel]);
      panel.setPointerCapture(event.pointerId);
    }
    const raw = at(event) - at(down);
    offset = toward === "both" ? raw : toward * Math.max(0, toward * raw);
    if (event.timeStamp > lastTime) speed = (at(event) - last) / (event.timeStamp - lastTime);
    last = at(event);
    lastTime = event.timeStamp;
    gsap.set(panel, { [axis]: offset, ...(toward === "both" ? { opacity: 1 - Math.min(0.7, Math.abs(offset) / 260) } : {}) });
    if (backdrop) gsap.set(backdrop, { opacity: 1 - Math.min(1, Math.abs(offset) / size) });
  }

  function back(): void {
    gsap.to(panel, { [axis]: 0, opacity: 1, duration: 0.5, ease: spring(0.3), clearProps: "transform,opacity" });
    if (backdrop) gsap.to(backdrop, { opacity: 1, duration: 0.25, ease: "none", clearProps: "opacity" });
  }

  function up(event: PointerEvent): void {
    if (event.pointerId !== down.pointerId) return;
    stop();
    if (!active) return;
    panel.addEventListener("click", swallow, { capture: true, once: true });
    setTimeout(() => panel.removeEventListener("click", swallow, true));
    const outward = toward === "both" ? Math.sign(offset) || 1 : toward;
    const gone = event.type !== "pointercancel" && (Math.abs(offset) > limit || (speed * outward > FAST_PX_PER_MS && Math.abs(offset) > START_PX));
    onRelease?.();
    if (!gone) return back();
    markPulled(panel, { axis, sign: outward as 1 | -1 });
    onDismiss();
    setTimeout(() => {
      if (!panel.isConnected || panel.closest("[data-motion-leaving]")) return;
      unmarkPulled(panel);
      back();
    }, ANSWER_MS);
  }

  function stop(): void {
    window.removeEventListener("pointermove", move);
    window.removeEventListener("pointerup", up);
    window.removeEventListener("pointercancel", up);
  }
  window.addEventListener("pointermove", move);
  window.addEventListener("pointerup", up);
  window.addEventListener("pointercancel", up);
}

/** Letting go over a link ends the pull, it doesn't follow the link. */
function swallow(event: Event): void {
  event.preventDefault();
  event.stopPropagation();
}
