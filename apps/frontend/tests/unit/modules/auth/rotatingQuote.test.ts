import { afterEach, describe, expect, it, vi } from "vitest";

import RotatingQuote from "@/modules/auth/components/RotatingQuote.vue";

import { mountWithApp } from "../../helpers/mount";

// GSAP runs its own clock: wait for it (`vi.waitFor`) instead of faking timers.
describe("rotating motto", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("starts with a random motto and moves on to the next one", async () => {
    vi.spyOn(Math, "random").mockReturnValue(0);
    const { wrapper } = await mountWithApp(RotatingQuote, { props: { intervalMs: 40 } });
    const quote = () => wrapper.get('[data-testid="quote"]').text();
    expect(quote()).toBe("„Große Geschichten beginnen mit einem Ort.“");

    await vi.waitFor(() => expect(quote()).toBe("„Jede Legende beginnt mit einer Entscheidung.“"));
    await vi.waitFor(() => expect(quote()).toBe("„Große Abenteuer beginnen mit kleinen Schritten.“"));
    wrapper.unmount();
  });

  it("stops changing while paused and goes on when resumed", async () => {
    vi.spyOn(Math, "random").mockReturnValue(0);
    const { wrapper } = await mountWithApp(RotatingQuote, { props: { intervalMs: 40 } });
    const quote = () => wrapper.get('[data-testid="quote"]').text();
    const button = () => wrapper.get('[data-testid="quote-pause"]');

    expect(button().attributes("aria-label")).toBe("Sprüche anhalten");
    await button().trigger("click");
    expect(button().attributes("aria-label")).toBe("Sprüche weiterlaufen lassen");

    await new Promise((resolve) => setTimeout(resolve, 150));
    expect(quote()).toBe("„Große Geschichten beginnen mit einem Ort.“");

    await button().trigger("click");
    await vi.waitFor(() => expect(quote()).toBe("„Jede Legende beginnt mit einer Entscheidung.“"));
    wrapper.unmount();
  });

  it("is translated", async () => {
    vi.spyOn(Math, "random").mockReturnValue(0.99);
    const { wrapper } = await mountWithApp(RotatingQuote, { locale: "en" });
    expect(wrapper.get('[data-testid="quote"]').text()).toBe("“New stories are waiting to be told.”");
    wrapper.unmount();
  });
});
