import { enableAutoUnmount, mount } from "@vue/test-utils";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { defineComponent, nextTick } from "vue";

import GlideMarker from "@/core/motion/GlideMarker.vue";
import MotionPresence from "@/core/motion/MotionPresence.vue";
import { flowFor, loadMotion } from "@/core/motion/effects";
import { MOTION_EFFECTS, motionConfig } from "@/core/motion/effects/config";
import { PLAIN_CLASS } from "@/core/motion/effects/plain";
import { gsap } from "@/core/motion/gsap";
import { setUserReducedMotion } from "@/core/motion/reducedMotion";

const Panel = defineComponent({
  components: { MotionPresence },
  props: { open: Boolean, farewell: Boolean },
  template: `<div class="host"><MotionPresence effect="popover" :farewell="farewell"><div v-if="open" class="panel">Inhalt</div></MotionPresence></div>`,
});
const mountPanel = (props: { open: boolean; farewell?: boolean }) =>
  mount(Panel, { props, attachTo: document.body, global: { stubs: { transition: false } } });
const panels = () => document.querySelectorAll<HTMLElement>(".panel");

beforeEach(async () => {
  vi.stubGlobal("ResizeObserver", class {
    observe() {}
    unobserve() {}
    disconnect() {}
  });
  await loadMotion();
  gsap.globalTimeline.timeScale(20);
});
afterEach(() => {
  Object.assign(motionConfig, { style: "flow", off: [] });
  gsap.globalTimeline.timeScale(1);
  vi.unstubAllGlobals();
  setUserReducedMotion(false);
  document.body.innerHTML = "";
});
enableAutoUnmount(afterEach);

describe("central switch", () => {
  it("gives every effect in the flow style and none in the plain one", () => {
    expect(MOTION_EFFECTS.every((effect) => flowFor(effect))).toBe(true);
    motionConfig.style = "plain";
    expect(MOTION_EFFECTS.some((effect) => flowFor(effect))).toBe(false);
  });

  it("switches a single effect off", () => {
    motionConfig.off = ["dialog"];
    expect(flowFor("dialog")).toBeNull();
    expect(flowFor("drawer")).not.toBeNull();
  });

  it("stands still with reduced motion, whatever the style", () => {
    setUserReducedMotion(true);
    expect(MOTION_EFFECTS.some((effect) => flowFor(effect))).toBe(false);
  });

  it("has a plain class for everything that appears", () => {
    for (const effect of Object.keys(PLAIN_CLASS)) expect(MOTION_EFFECTS).toContain(effect);
  });
});

describe("MotionPresence", () => {
  it("ends without leftovers and removes what closed", async () => {
    const wrapper = mountPanel({ open: false });
    await wrapper.setProps({ open: true });
    expect(panels()).toHaveLength(1);
    await vi.waitFor(() => expect(panels()[0]!.style.cssText).toBe(""));
    await wrapper.setProps({ open: false });
    expect(panels()[0]!.hasAttribute("data-motion-leaving")).toBe(true);
    await vi.waitFor(() => expect(panels()).toHaveLength(0));
  });

  it("survives opening again in the middle of closing", async () => {
    const wrapper = mountPanel({ open: true });
    for (const open of [false, true, false, true]) await wrapper.setProps({ open });
    await vi.waitFor(() => {
      expect(panels()).toHaveLength(1);
      expect(panels()[0]!.style.cssText).toBe("");
    });
    expect(panels()[0]!.hasAttribute("data-motion-leaving")).toBe(false);
  });

  it("says goodbye inert when its component goes with its route", async () => {
    const Routed = {
      components: { MotionPresence },
      template: `<Teleport to="body"><MotionPresence effect="popover" farewell><div class="panel">Inhalt</div></MotionPresence></Teleport>`,
    };
    const parent = mount(
      { components: { Routed }, props: { there: Boolean }, template: `<div><Routed v-if="there" /></div>` },
      { props: { there: true }, attachTo: document.body, global: { stubs: { transition: false } } },
    );
    expect(panels()).toHaveLength(1);
    await parent.setProps({ there: false });
    expect(panels()).toHaveLength(1);
    expect(panels()[0]!.getAttribute("aria-hidden")).toBe("true");
    await vi.waitFor(() => expect(panels()).toHaveLength(0));
  });

  it("uses the classes of the plain style when switched", async () => {
    motionConfig.style = "plain";
    const wrapper = mountPanel({ open: false });
    await wrapper.setProps({ open: true });
    expect(panels()[0]!.className).toContain(`${PLAIN_CLASS.popover}-enter-active`);
  });
});

describe("GlideMarker", () => {
  const Strip = defineComponent({
    components: { GlideMarker },
    props: { active: { type: String, default: "" } },
    template: `<div class="strip"><GlideMarker selector=".on" :active="active" /><b :class="{ on: active === 'a' }">a</b></div>`,
  });

  it("marks its container only while it glides", async () => {
    const wrapper = mount(Strip, { props: { active: "a" }, attachTo: document.body });
    await nextTick();
    expect(wrapper.find(".glide-marker").exists()).toBe(true);
    expect(wrapper.attributes("data-glide")).toBe("");
    motionConfig.style = "plain";
    await nextTick();
    await nextTick();
    expect(wrapper.find(".glide-marker").exists()).toBe(false);
    expect(wrapper.attributes("data-glide")).toBeUndefined();
  });
});
