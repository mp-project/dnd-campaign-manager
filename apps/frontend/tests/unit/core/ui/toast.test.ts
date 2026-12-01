import { flushPromises } from "@vue/test-utils";
import { afterEach, describe, expect, it, vi } from "vitest";

import ToastHost from "@/components/content/ToastHost.vue";
import { TOAST_DURATION_MS, useToast } from "@/core/ui/toast";

import { mountWithApp } from "../../helpers/mount";

describe("toasts", () => {
  afterEach(() => {
    vi.useRealTimers();
    const { toasts, dismiss } = useToast();
    toasts.value.forEach((toast) => dismiss(toast.id));
    document.body.innerHTML = "";
  });

  it("shows a toast in the polite live region and closes it after its time", async () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    const { wrapper } = await mountWithApp(ToastHost);
    useToast().show("Einladung gesendet.");
    await flushPromises();

    const region = document.querySelector('[role="status"][aria-live="polite"]')!;
    expect(region.textContent).toContain("Einladung gesendet.");
    vi.advanceTimersByTime(TOAST_DURATION_MS + 10);
    await flushPromises();
    expect(useToast().toasts.value).toHaveLength(0);
    wrapper.unmount();
  });

  it("holds the toast while hovered, and runs its action once", async () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    const run = vi.fn();
    const { wrapper } = await mountWithApp(ToastHost);
    useToast().show("„Notiz 02“ ist archiviert.", { action: { label: "Rückgängig", run } });
    await flushPromises();

    const toast = document.querySelector(".toast") as HTMLElement;
    toast.dispatchEvent(new MouseEvent("mouseenter"));
    vi.advanceTimersByTime(60_000);
    await flushPromises();
    expect(useToast().toasts.value).toHaveLength(1);

    const action = [...toast.querySelectorAll("button")].find((button) => button.textContent?.includes("Rückgängig"))!;
    action.click();
    await flushPromises();
    expect(run).toHaveBeenCalledTimes(1);
    expect(useToast().toasts.value).toHaveLength(0);
    wrapper.unmount();
  });
});
