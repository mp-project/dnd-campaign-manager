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

  it("keeps a toast under way until an update turns it into its result, which then times out", async () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    const { wrapper } = await mountWithApp(ToastHost);
    const id = useToast().show("Export läuft.", { tone: "info", progress: 0.4, duration: null });
    await flushPromises();

    expect(document.querySelector('.toast [role="progressbar"]')?.getAttribute("aria-valuenow")).toBe("40");
    vi.advanceTimersByTime(60_000);
    await flushPromises();
    expect(useToast().toasts.value).toHaveLength(1);

    expect(useToast().update(id, "Export fertig.")).toBe(true);
    await flushPromises();
    expect(document.querySelectorAll(".toast")).toHaveLength(1);
    expect(document.querySelector(".toast")?.textContent).toContain("Export fertig.");
    expect(document.querySelector('.toast [role="progressbar"]')).toBeNull();
    vi.advanceTimersByTime(TOAST_DURATION_MS + 10);
    await flushPromises();
    expect(useToast().toasts.value).toHaveLength(0);
    expect(useToast().update(id, "Zu spät.")).toBe(false);
    wrapper.unmount();
  });

  it("drops the oldest timed toast first, keeping one under way", async () => {
    const { show, toasts } = useToast();
    show("Läuft.", { progress: 0, duration: null });
    show("Eins.");
    show("Zwei.");
    show("Drei.");

    expect(toasts.value.map((toast) => toast.message)).toEqual(["Läuft.", "Zwei.", "Drei."]);
  });
});
