import { reactive } from "vue";

/**
 * The central switch of the app's motion. Components only say what happens (`MotionPresence
 * effect="dialog"`, `GlideMarker` …); how it looks is decided here and in this folder:
 * - change how something moves: its values in `flow.ts`;
 * - switch one effect off: add its name to `off`;
 * - remove the whole style: `style: "plain"`, the short fades and slides of `plain.ts`. `flow.ts`
 *   can then be deleted together with its import in `index.ts`; no component changes.
 * Reduced motion wins over all of it.
 */
export const MOTION_EFFECTS = [
  "page",
  "publicPage",
  "skeleton",
  "tab",
  "section",
  "marker",
  "group",
  "sidebar",
  "menu",
  "popover",
  "dialog",
  "sheet",
  "drawer",
  "navPanel",
  "backdrop",
  "bar",
  "list",
  "saved",
  "toast",
  "letter",
  "note",
  "count",
  "drag",
] as const;

export type MotionEffect = (typeof MOTION_EFFECTS)[number];
export type MotionStyle = "flow" | "plain";

/** Reactive, so the showcase (`/_bausteine`) can compare the styles. */
export const motionConfig = reactive<{ style: MotionStyle; off: MotionEffect[] }>({
  style: "flow",
  off: [],
});
