import { afterEach, describe, expect, it, vi } from "vitest";
import { defineComponent, h, nextTick, ref } from "vue";

import SkeletonSwitch from "@/components/base/SkeletonSwitch.vue";
import { SKELETON_DELAY_MS, SKELETON_MIN_MS } from "@/core/ui/skeleton";

import { mountWithApp } from "../../helpers/mount";

function host(loading: ReturnType<typeof ref<boolean>>) {
  return defineComponent({
    setup: () => () =>
      h(SkeletonSwitch, { loading: !!loading.value }, { skeleton: () => h("p", { class: "sk" }, "…"), default: () => h("p", { class: "content" }, "Inhalt") }),
  });
}

describe("SkeletonSwitch", () => {
  afterEach(() => {
    vi.useRealTimers();
    document.body.innerHTML = "";
  });

  it("shows nothing at first, the skeleton after the delay, and keeps it the minimum time", async () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "Date"] });
    const loading = ref(true);
    const { wrapper } = await mountWithApp(host(loading));

    expect(wrapper.find(".sk").exists()).toBe(false);
    expect(wrapper.find('[aria-busy="true"]').exists()).toBe(true);
    vi.advanceTimersByTime(SKELETON_DELAY_MS);
    await nextTick();
    expect(wrapper.find(".sk").exists()).toBe(true);

    loading.value = false;
    await nextTick();
    expect(wrapper.find(".content").exists()).toBe(false);
    vi.advanceTimersByTime(SKELETON_MIN_MS);
    await nextTick();
    expect(wrapper.find(".content").exists()).toBe(true);
    wrapper.unmount();
  });

  it("never flashes the skeleton for a fast answer", async () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "Date"] });
    const loading = ref(true);
    const { wrapper } = await mountWithApp(host(loading));

    vi.advanceTimersByTime(SKELETON_DELAY_MS / 2);
    loading.value = false;
    await nextTick();
    expect(wrapper.find(".content").exists()).toBe(true);
    vi.advanceTimersByTime(SKELETON_DELAY_MS);
    await nextTick();
    expect(wrapper.find(".sk").exists()).toBe(false);
    wrapper.unmount();
  });
});
