import { afterEach, describe, expect, it, vi } from "vitest";
import { defineComponent, h, nextTick } from "vue";

import { RECONNECT_NOTICE_MS, useConnectionNotice } from "@/core/realtime/connectionNotice";
import { setRealtimeClosed, setRealtimeConnected } from "@/core/realtime/status";

import { mountWithApp } from "../../helpers/mount";

async function mountNotice() {
  let notice!: ReturnType<typeof useConnectionNotice>;
  const { wrapper } = await mountWithApp(
    defineComponent({
      setup() {
        notice = useConnectionNotice();
        return () => h("span");
      },
    }),
  );
  return { wrapper, notice };
}

describe("connection notice", () => {
  afterEach(() => {
    vi.useRealTimers();
    setRealtimeClosed();
    vi.spyOn(navigator, "onLine", "get").mockRestore();
  });

  it("says nothing when the channel never connected, 'reconnecting' after a lasting loss", async () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    const { wrapper, notice } = await mountNotice();
    expect(notice.value).toBeNull();

    setRealtimeConnected(true);
    setRealtimeConnected(false);
    await nextTick();
    vi.advanceTimersByTime(RECONNECT_NOTICE_MS - 100);
    expect(notice.value).toBeNull();
    vi.advanceTimersByTime(200);
    expect(notice.value).toBe("reconnecting");

    setRealtimeConnected(true);
    await nextTick();
    expect(notice.value).toBeNull();
    wrapper.unmount();
  });

  it("says 'offline' while the browser has no network", async () => {
    const { wrapper, notice } = await mountNotice();
    vi.spyOn(navigator, "onLine", "get").mockReturnValue(false);
    window.dispatchEvent(new Event("offline"));
    await nextTick();
    expect(notice.value).toBe("offline");
    wrapper.unmount();
  });
});
