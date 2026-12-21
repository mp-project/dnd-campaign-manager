import type { MotionEffect } from "./config";

/** Effects of something appearing and disappearing (`MotionPresence`). */
export type PresenceEffect = Extract<
  MotionEffect,
  "group" | "menu" | "popover" | "dialog" | "sheet" | "drawer" | "navPanel" | "backdrop" | "bar" | "toast" | "note"
>;

/**
 * The plain style: the transition class of `main.css` per effect, `null` for a change without
 * motion. It also serves while the flow effects are still loading, or couldn't be loaded.
 */
export const PLAIN_CLASS: Record<PresenceEffect, string | null> = {
  group: null,
  menu: "fade",
  popover: "fade",
  dialog: "fade",
  sheet: "slide-up",
  drawer: "drawer",
  navPanel: "slide-left",
  backdrop: "fade",
  bar: null,
  toast: "fade",
  note: "fade",
};
