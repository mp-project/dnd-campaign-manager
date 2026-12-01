import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const sdk = vi.hoisted(() => {
  const client = {
    start: vi.fn(async () => undefined),
    stop: vi.fn(async () => undefined),
    clearAllState: vi.fn(async () => undefined),
    getUserId: vi.fn(async () => null as string | null),
    setUserId: vi.fn(async () => undefined),
  };
  return {
    client,
    loaded: vi.fn(),
    Client: vi.fn(function Client() {
      return client;
    }),
  };
});

vi.mock("@pusher/push-notifications-web", () => {
  sdk.loaded();
  return { Client: sdk.Client };
});

type Permission = NotificationPermission;

function stubBrowser(permission: Permission, answer: Permission = permission) {
  const notification = {
    permission,
    requestPermission: vi.fn(async () => {
      notification.permission = answer;
      return answer;
    }),
  };
  vi.stubGlobal("Notification", notification);
  vi.stubGlobal("isSecureContext", true);
  Object.defineProperty(navigator, "serviceWorker", { value: {}, configurable: true });
  return notification;
}

/** The module reads the instance id once, so each test loads it fresh. */
async function loadModule() {
  vi.resetModules();
  return import("@/services/pushNotifications");
}

describe("push notifications", () => {
  beforeEach(() => {
    vi.stubEnv("VITE_PUSHER_BEAMS_INSTANCE_ID", "instance-1");
    sdk.loaded.mockClear();
    sdk.Client.mockClear();
    Object.values(sdk.client).forEach((fn) => fn.mockClear());
    localStorage.clear();
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it("tells whether push works here without loading the SDK", async () => {
    stubBrowser("default");
    const push = await loadModule();

    expect(push.pushState()).toBe("off");
    await push.linkPushDevice("user-1");

    expect(sdk.loaded).not.toHaveBeenCalled();
  });

  it("is unsupported without an instance id", async () => {
    vi.stubEnv("VITE_PUSHER_BEAMS_INSTANCE_ID", "");
    stubBrowser("granted");
    const push = await loadModule();

    expect(push.pushState()).toBe("unsupported");
    expect(await push.enablePush("user-1")).toBe(false);
    expect(sdk.loaded).not.toHaveBeenCalled();
  });

  it("loads the SDK and links the device once the browser allows notifications", async () => {
    stubBrowser("granted");
    const push = await loadModule();

    await push.linkPushDevice("user-1");

    expect(sdk.Client).toHaveBeenCalledWith({ instanceId: "instance-1" });
    expect(sdk.client.setUserId).toHaveBeenCalledWith("user-1", expect.anything());
  });

  it("asks for permission before loading the SDK, and loads nothing on a no", async () => {
    const notification = stubBrowser("default", "denied");
    const push = await loadModule();

    expect(await push.enablePush("user-1")).toBe(false);
    expect(notification.requestPermission).toHaveBeenCalled();
    expect(sdk.loaded).not.toHaveBeenCalled();
  });

  it("links after a yes", async () => {
    stubBrowser("default", "granted");
    const push = await loadModule();

    expect(await push.enablePush("user-1")).toBe(true);
    expect(sdk.client.setUserId).toHaveBeenCalledWith("user-1", expect.anything());
  });
});
