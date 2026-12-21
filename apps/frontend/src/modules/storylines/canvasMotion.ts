/**
 * How the storyline canvas moves things: every change of places (a preview while a scene is dragged,
 * letting it go, arranging, giving an act room, newer data) glides instead of jumping. The motion
 * remembers where each node is shown; asked to show new places it moves every node that is
 * elsewhere in one tween, from wherever it is at that moment, so a new change during a glide carries
 * on smoothly. Nodes are moved through `apply` (Vue Flow's `updateNode`), so the ways follow them.
 * With reduced motion everything goes straight to its place.
 */
import { gsap, motionDuration, motionEase } from "@/core/motion/gsap";

/** Where a node is shown; a band also has its size. */
export type NodePlace = { x: number; y: number; width?: number; height?: number };

const close = (left: number | undefined, right: number | undefined) => Math.abs((left ?? 0) - (right ?? 0)) < 0.5;

/** Whether two places differ enough to be moved. */
export const differs = (from: NodePlace, to: NodePlace) =>
  !close(from.x, to.x) || !close(from.y, to.y) || !close(from.width, to.width) || !close(from.height, to.height);

/** The place a share `t` (0..1) of the way from `from` to `to`. */
export function between(from: NodePlace, to: NodePlace, t: number): NodePlace {
  const at = (left: number, right: number) => left + (right - left) * t;
  const place: NodePlace = { x: at(from.x, to.x), y: at(from.y, to.y) };
  if (to.width !== undefined) place.width = at(from.width ?? to.width, to.width);
  if (to.height !== undefined) place.height = at(from.height ?? to.height, to.height);
  return place;
}

export type NodeMotion = {
  /** Where a node is shown now (mid-glide too), if it was shown. */
  placeOf: (id: string) => NodePlace | undefined;
  /** A node is shown at `place` without gliding (the scene under the pointer, set by Vue Flow). */
  note: (id: string, place: NodePlace) => void;
  /** Glides the nodes to `targets`; nodes shown for the first time and `still` ones are put there at once. */
  glide: (targets: ReadonlyMap<string, NodePlace>, still?: ReadonlySet<string>) => void;
  /** Takes `targets` as where the nodes are shown, without moving any (they were handed over there). */
  settle: (targets: ReadonlyMap<string, NodePlace>) => void;
  /** Ends a running glide where it is. */
  stop: () => void;
};

export function createNodeMotion(apply: (id: string, place: NodePlace) => void, reduced: () => boolean): NodeMotion {
  const shown = new Map<string, NodePlace>();
  let tween: gsap.core.Tween | null = null;

  function stop(): void {
    tween?.kill();
    tween = null;
  }

  function glide(targets: ReadonlyMap<string, NodePlace>, still: ReadonlySet<string> = new Set()): void {
    stop();
    const moving: { id: string; from: NodePlace; to: NodePlace }[] = [];
    for (const [id, to] of targets) {
      const from = shown.get(id);
      if (from && !still.has(id) && differs(from, to)) moving.push({ id, from, to });
      else shown.set(id, to);
    }
    for (const id of [...shown.keys()]) if (!targets.has(id)) shown.delete(id);
    if (moving.length === 0) return;
    const finish = () => {
      for (const { id, to } of moving) {
        shown.set(id, to);
        apply(id, to);
      }
    };
    if (reduced()) {
      finish();
      return;
    }
    const progress = { t: 0 };
    tween = gsap.to(progress, {
      t: 1,
      duration: motionDuration("base"),
      ease: motionEase("out"),
      onUpdate: () => {
        for (const { id, from, to } of moving) {
          const place = between(from, to, progress.t);
          shown.set(id, place);
          apply(id, place);
        }
      },
      onComplete: () => {
        tween = null;
        finish();
      },
    });
  }

  function settle(targets: ReadonlyMap<string, NodePlace>): void {
    stop();
    shown.clear();
    for (const [id, place] of targets) shown.set(id, place);
  }

  return { placeOf: (id) => shown.get(id), note: (id, place) => shown.set(id, place), glide, settle, stop };
}
