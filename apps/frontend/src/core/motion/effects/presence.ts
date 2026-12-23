import { nextTick } from "vue";

import type { WindowExchange } from "@/core/ui/contentWindow";

import { gsap } from "../gsap";
import { section } from "./contents";
import { clickedOrigin } from "./origin";
import { turnPage } from "./pageTurn";
import type { PresenceEffect } from "./plain";
import { inView, isPhone, partsOf, play } from "./runs";
import { spring } from "./spring";

export type PresenceContext = {
  /** What it comes out of (the trigger of a menu). */
  origin?: HTMLElement | null;
  /** The element shown before in the same place, perhaps still leaving: the movement goes on from there. */
  previous?: HTMLElement | null;
  leaving?: boolean;
};

type Entry = {
  timeline: gsap.core.Timeline;
  leaving: boolean;
  /** Reports the end, then puts the element at its place: reverting first would show a leaving one for a moment. */
  finish: () => void;
};

/** Closing runs faster than opening. */
const CLOSE_RATE = 1.5;
/** Phones: panels covering the screen open quickly and stand there with their contents at once. */
const PHONE_OPEN_S = 0.3;
/** Panels sliding away close in a movement of their own that starts at full speed. */
const CLOSE_S = 0.26;
const PHONE_CLOSE_S = 0.2;
const CLOSE_EASE = "power1.out";
/** A spring stands still long before its end; closing starts where the movement is visible. */
const CLOSE_FROM = 0.8;

const entries = new WeakMap<HTMLElement, Entry>();
const origins = new WeakMap<HTMLElement, HTMLElement>();
/** Panels let go by the finger, with the distance they were pulled. */
const pulled = new WeakMap<HTMLElement, { axis: "x" | "y"; sign: 1 | -1 }>();

const part = (element: HTMLElement, name: string) => element.querySelector<HTMLElement>(`[data-motion="${name}"]`);
const paused = () => gsap.timeline({ paused: true });

function fade(element: HTMLElement): gsap.core.Timeline {
  return paused().fromTo(element, { opacity: 0 }, { opacity: 1, duration: 0.3, ease: "none" }, 0);
}

function menu(element: HTMLElement, { origin }: PresenceContext): gsap.core.Timeline {
  void nextTick(() => {
    if (!origin) return;
    const at = origin.getBoundingClientRect();
    const x = at.left + at.width / 2 - Number.parseFloat(element.style.left || "0");
    element.style.transformOrigin = `${Math.min(Math.max(14, x), element.offsetWidth - 14)}px 0`;
  });
  return paused()
    .fromTo(element, { opacity: 0 }, { opacity: 1, duration: 0.12, ease: "none" }, 0)
    .fromTo(element, { scale: 0.86, y: -8 }, { scale: 1, y: 0, duration: 0.36, ease: spring(0.28) }, 0);
}

function popover(element: HTMLElement): gsap.core.Timeline {
  return paused()
    .fromTo(element, { opacity: 0 }, { opacity: 1, duration: 0.12, ease: "none" }, 0)
    .fromTo(element, { scale: 0.92, y: 10 }, { scale: 1, y: 0, duration: 0.4, ease: spring(0.2) }, 0);
}

function sheet(element: HTMLElement): gsap.core.Timeline {
  return paused().fromTo(element, { yPercent: 100 }, { yPercent: 0, duration: isPhone() ? PHONE_OPEN_S : 0.5, ease: spring(0.1) }, 0);
}

/**
 * Desktop: the clicked row or card becomes the dialog. Phone: a sheet from below. The contents show
 * once the panel has nearly its shape, through a rule on the panel (`data-motion-veiled`), so contents
 * that load meanwhile wait as well.
 */
function dialog(element: HTMLElement, { leaving }: PresenceContext): gsap.core.Timeline {
  const panel = part(element, "panel") ?? element;
  const backdrop = part(element, "backdrop");
  const timeline = paused();
  if (backdrop) timeline.fromTo(backdrop, { opacity: 0 }, { opacity: 1, duration: 0.3, ease: "none" }, 0);
  if (isPhone() && !panel.hasAttribute("data-motion-full")) {
    return timeline.fromTo(panel, { yPercent: 100 }, { yPercent: 0, duration: PHONE_OPEN_S, ease: spring(0.1) }, 0);
  }

  const known = origins.get(element);
  const origin = known ?? (leaving ? null : clickedOrigin());
  if (origin) origins.set(element, origin);
  if (isPhone() || !origin || element.contains(origin) || !inView(origin)) {
    return timeline
      .fromTo(panel, { opacity: 0 }, { opacity: 1, duration: 0.12, ease: "none" }, 0)
      .fromTo(panel, { scale: 0.92, y: 18 }, { scale: 1, y: 0, duration: 0.42, ease: spring(0.2) }, 0);
  }
  const from = origin.getBoundingClientRect();
  const to = panel.getBoundingClientRect();
  panel.setAttribute("data-motion-veiled", "");
  return timeline
    .fromTo(
      panel,
      {
        x: from.left + from.width / 2 - (to.left + to.width / 2),
        y: from.top + from.height / 2 - (to.top + to.height / 2),
        scaleX: from.width / to.width,
        scaleY: from.height / to.height,
      },
      { x: 0, y: 0, scaleX: 1, scaleY: 1, duration: 0.5, ease: spring(0.14) },
      0,
    )
    .fromTo(panel, { opacity: 0 }, { opacity: 1, duration: 0.08, ease: "none" }, 0)
    .fromTo(panel, { "--motion-veil": 0 }, { "--motion-veil": 1, duration: 0.2, ease: "none" }, 0.13);
}

/** The editor slides in while the page behind it gives way a little. */
function drawer(element: HTMLElement): gsap.core.Timeline {
  const duration = isPhone() ? PHONE_OPEN_S : 0.52;
  const timeline = paused().fromTo(part(element, "panel"), { xPercent: 102 }, { xPercent: 0, duration, ease: spring(0) }, 0);
  const backdrop = element.querySelector("[data-overlay-backdrop]");
  if (backdrop) timeline.fromTo(backdrop, { opacity: 0 }, { opacity: 1, duration: 0.3, ease: "none" }, 0);
  const page = backdrop && !isPhone() && element.closest("#overlay-host") ? document.querySelector("#main > .parchment-frame") : null;
  if (page) timeline.fromTo(page, { x: 0 }, { x: -36, duration, ease: spring(0) }, 0);
  return timeline;
}

function navPanel(element: HTMLElement): gsap.core.Timeline {
  return paused().fromTo(element, { xPercent: -102 }, { xPercent: 0, duration: isPhone() ? PHONE_OPEN_S : 0.5, ease: spring(0) }, 0);
}

/** Opens and closes by height: what stands below moves along (no transform can do that). */
function group(element: HTMLElement): gsap.core.Timeline {
  return paused()
    .set(element, { overflow: "hidden" }, 0)
    .fromTo(element, { height: 0 }, { height: element.offsetHeight, duration: 0.4, ease: spring(0) }, 0)
    .fromTo(element, { opacity: 0 }, { opacity: 1, duration: 0.25, ease: "none" }, 0);
}

function bar(element: HTMLElement): gsap.core.Timeline {
  return paused()
    .set(element, { overflow: "hidden" }, 0)
    .fromTo(element, { height: 0 }, { height: element.offsetHeight, duration: 0.3, ease: "power3.out" }, 0);
}

function toast(element: HTMLElement): gsap.core.Timeline {
  return paused()
    .fromTo(element, { opacity: 0 }, { opacity: 1, duration: 0.14, ease: "none" }, 0)
    .fromTo(element, { y: 64, scale: 0.9 }, { y: 0, scale: 1, duration: 0.6, ease: spring(0.3) }, 0);
}

function note(element: HTMLElement): gsap.core.Timeline {
  return paused()
    .set(element, { transformOrigin: "100% 50%" }, 0)
    .fromTo(element, { opacity: 0 }, { opacity: 1, duration: 0.2, ease: "none" }, 0)
    .fromTo(element, { x: 26, scale: 0.8 }, { x: 0, scale: 1, duration: 0.5, ease: spring(0.3) }, 0);
}

const BUILD: Record<PresenceEffect, (element: HTMLElement, context: PresenceContext) => gsap.core.Timeline> = {
  backdrop: fade,
  menu,
  popover,
  sheet,
  dialog,
  drawer,
  navPanel,
  group,
  bar,
  toast,
  note,
};

/** What comes in after the thing itself, once; it plays no part in closing. Not on phones, where the panel fills the screen. */
function enterContents(effect: PresenceEffect, element: HTMLElement): void {
  if ((effect === "drawer" || effect === "navPanel") && isPhone()) return;
  if (effect === "drawer") {
    const body = part(element, "body");
    const parts = body ? partsOf(body.children).slice(0, 8) : [];
    play(parts, (timeline) => {
      timeline.fromTo(parts, { x: 44, opacity: 0 }, { x: 0, opacity: 1, duration: 0.45, ease: spring(0.1), stagger: 0.035 }, 0.1);
    });
    const sections = [...element.querySelectorAll<HTMLElement>('[data-motion="sections"] > li:not(.glide-marker)')].filter(inView);
    play(sections, (timeline) => {
      timeline.fromTo(sections, { x: 22, opacity: 0 }, { x: 0, opacity: 1, duration: 0.4, ease: spring(0.1), stagger: 0.02 }, 0.08);
    });
  } else if (effect === "navPanel") {
    const items = [...element.querySelectorAll<HTMLElement>("nav > ul > li, nav > p, nav > div")].filter(inView).slice(0, 16);
    play(items, (timeline) => {
      timeline.fromTo(items, { x: -22, opacity: 0 }, { x: 0, opacity: 1, duration: 0.4, ease: spring(0.1), stagger: 0.018 }, 0.06);
    });
  } else if (effect === "group") {
    const items = [...element.children].filter((child): child is HTMLElement => child instanceof HTMLElement);
    play(items, (timeline) => {
      timeline.fromTo(items, { x: -12, opacity: 0 }, { x: 0, opacity: 1, duration: 0.36, ease: spring(0.1), stagger: 0.028 }, 0.02);
    });
  }
}

/**
 * The way out of a panel that slides away, once it stood open: a movement of its own, since the
 * opening's spring, played backwards, would stand nearly still at first. Null: play the opening back.
 */
function slideAway(effect: PresenceEffect, element: HTMLElement): gsap.core.Timeline | null {
  const duration = isPhone() ? PHONE_CLOSE_S : CLOSE_S;
  const panel = part(element, "panel");
  const backdrop = element.querySelector<HTMLElement>('[data-overlay-backdrop], [data-motion="backdrop"]');
  const timeline = paused();
  if (backdrop) timeline.to(backdrop, { opacity: 0, duration, ease: "none" }, 0);
  if (effect === "drawer" && panel) return timeline.to(panel, { xPercent: 102, duration, ease: CLOSE_EASE }, 0);
  if (effect === "navPanel") return timeline.to(element, { xPercent: -102, duration, ease: CLOSE_EASE }, 0);
  if (effect === "sheet") return timeline.to(element, { yPercent: 100, duration, ease: CLOSE_EASE }, 0);
  if (effect === "dialog" && panel && isPhone() && !panel.hasAttribute("data-motion-full")) {
    return timeline.to(panel, { yPercent: 100, duration, ease: CLOSE_EASE }, 0);
  }
  return null;
}

/** The way out of something pulled away by the finger: on in the same direction. */
function letGo(element: HTMLElement): gsap.core.Timeline | null {
  const panel = [element, part(element, "panel")].find((candidate) => candidate && pulled.has(candidate));
  if (!panel) return null;
  const { axis, sign } = pulled.get(panel)!;
  pulled.delete(panel);
  const distance = sign * ((axis === "x" ? panel.offsetWidth : panel.offsetHeight) + 24);
  const timeline = paused().to(panel, { [axis]: distance, duration: 0.24, ease: "power2.in" }, 0);
  const backdrop = part(element, "backdrop");
  if (backdrop) timeline.to(backdrop, { opacity: 0, duration: 0.22, ease: "none" }, 0);
  return timeline;
}

export function markPulled(panel: HTMLElement, pull: { axis: "x" | "y"; sign: 1 | -1 }): void {
  pulled.set(panel, pull);
}
export function unmarkPulled(panel: HTMLElement): void {
  pulled.delete(panel);
}

/** Ends an opening movement around `inside` at once (a finger takes the panel over). */
export function finishAround(inside: HTMLElement): void {
  for (let current: HTMLElement | null = inside; current; current = current.parentElement) entries.get(current)?.finish();
}

function start(element: HTMLElement, timeline: gsap.core.Timeline, leaving: boolean, done: () => void): Entry {
  let ended = false;
  const entry: Entry = {
    timeline,
    leaving,
    finish() {
      if (ended) return;
      ended = true;
      if (entries.get(element) === entry) entries.delete(element);
      done();
      timeline.revert();
      part(element, "panel")?.removeAttribute("data-motion-veiled");
    },
  };
  entries.set(element, entry);
  return entry;
}

export function enter(effect: PresenceEffect, element: HTMLElement, context: PresenceContext, done: () => void): void {
  const before = entries.get(element) ?? (context.previous ? entries.get(context.previous) : undefined);
  const resumeAt = before?.leaving ? before.timeline.progress() : 0;
  before?.finish();
  element.removeAttribute("data-motion-leaving");

  const timeline = BUILD[effect](element, context);
  const entry = start(element, timeline, false, done);
  timeline.eventCallback("onComplete", () => queueMicrotask(entry.finish));
  timeline.progress(resumeAt).play();
  if (resumeAt === 0) enterContents(effect, element);
}

export function leave(effect: PresenceEffect, element: HTMLElement, context: PresenceContext, done: () => void): void {
  const before = entries.get(element);
  const from = before && !before.leaving ? before.timeline.progress() : CLOSE_FROM;
  before?.finish();
  element.setAttribute("data-motion-leaving", "");

  const stoodOpen = !before || before.leaving;
  const away = letGo(element) ?? (effect === "toast" ? leaveToast(element) : stoodOpen ? slideAway(effect, element) : null);
  const timeline = away ?? BUILD[effect](element, { ...context, leaving: true });
  if (effect === "drawer" && element.hasAttribute("data-motion-saved")) confirmSaved(element);
  const entry = start(element, timeline, true, done);
  const finish = () => queueMicrotask(entry.finish);
  if (away) {
    timeline.eventCallback("onComplete", finish).play();
  } else if (from <= 0) {
    entry.finish();
  } else {
    timeline.eventCallback("onReverseComplete", finish);
    timeline.progress(from).timeScale(CLOSE_RATE).reverse();
  }
}

/** Ends the exchange that still runs when the next one starts. */
let endExchange: (() => void) | null = null;

/**
 * The window before gives way to the one already standing below it: for another content it is turned
 * over like a page, another tab of the same content only fades over. It starts once the new one is
 * painted: the time that takes would otherwise be missing from the movement.
 */
export function giveWay(element: HTMLElement, exchange: WindowExchange, done: () => void): void {
  endExchange?.();
  entries.get(element)?.finish();
  element.style.zIndex = "31";
  const panel = part(element, "panel") ?? element;
  const timeline = exchange === "tab" ? paused().to(panel, { opacity: 0, duration: 0.16, ease: "none" }) : turnPage(panel);
  const end = () => {
    if (endExchange !== end) return;
    endExchange = null;
    timeline.kill();
    done();
  };
  endExchange = end;
  timeline.eventCallback("onComplete", end);
  requestAnimationFrame(() => requestAnimationFrame(() => timeline.play()));
}

/** The contents of a window that took over from another one; below a turned page they already stand. */
export function arrive(element: HTMLElement, exchange: WindowExchange): void {
  const body = part(element, "body");
  if (exchange === "tab" && body) section(body, 1);
}

function leaveToast(element: HTMLElement): gsap.core.Timeline {
  return paused().to(element, { opacity: 0, scale: 0.9, y: 18, duration: 0.18, ease: "power2.in" });
}

/** The save button shows a check while the drawer leaves after storing. */
function confirmSaved(element: HTMLElement): void {
  const button = part(element, "save");
  const sign = button?.querySelector<SVGElement | HTMLElement>(".spinner, svg");
  if (!button || !sign) return;
  const check = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  check.setAttribute("viewBox", "0 0 24 24");
  check.setAttribute("width", "22");
  check.setAttribute("height", "22");
  const use = document.createElementNS("http://www.w3.org/2000/svg", "use");
  use.setAttribute("href", `${import.meta.env.BASE_URL}assets/icons/questaria.svg#ui-check`);
  check.append(use);
  sign.replaceWith(check);
  gsap.fromTo(check, { scale: 0, rotation: -50 }, { scale: 1, rotation: 0, duration: 0.4, ease: spring(0.4), transformOrigin: "50% 50%" });
}
