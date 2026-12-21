import { describe, expect, it, vi } from "vitest";

import { between, createNodeMotion, differs } from "@/modules/storylines/canvasMotion";

describe("canvas motion", () => {
  it("finds the place part of the way, sizes too", () => {
    expect(between({ x: 0, y: 0, width: 100, height: 50 }, { x: 100, y: 40, width: 200, height: 50 }, 0.5)).toEqual({ x: 50, y: 20, width: 150, height: 50 });
    expect(differs({ x: 0, y: 0 }, { x: 0.2, y: 0 })).toBe(false);
    expect(differs({ x: 0, y: 0, width: 10 }, { x: 0, y: 0, width: 20 })).toBe(true);
  });

  it("puts nodes shown for the first time in place and moves the others straight there with reduced motion", () => {
    const apply = vi.fn();
    const motion = createNodeMotion(apply, () => true);
    motion.glide(new Map([["a", { x: 0, y: 0 }]]));
    expect(apply).not.toHaveBeenCalled();

    motion.glide(new Map([["a", { x: 50, y: 0 }]]));
    expect(apply).toHaveBeenCalledWith("a", { x: 50, y: 0 });
    expect(motion.placeOf("a")).toEqual({ x: 50, y: 0 });
  });

  it("leaves still nodes to whoever moves them and forgets nodes no longer shown", () => {
    const apply = vi.fn();
    const motion = createNodeMotion(apply, () => true);
    motion.glide(new Map([["a", { x: 0, y: 0 }], ["b", { x: 0, y: 0 }]]));
    motion.glide(new Map([["a", { x: 9, y: 9 }]]), new Set(["a"]));

    expect(apply).not.toHaveBeenCalled();
    expect(motion.placeOf("b")).toBeUndefined();
  });
});
