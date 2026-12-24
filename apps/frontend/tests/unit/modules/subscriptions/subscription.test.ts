import { flushPromises } from "@vue/test-utils";
import { afterEach, describe, expect, it, vi } from "vitest";

// The API client keeps the fetch it finds when it is created, so the fake server comes first.
const server = vi.hoisted(() => {
  const state = {
    answers: {} as Record<string, { status: number; body?: unknown }>,
    sent: [] as Array<{ call: string; body: unknown }>,
  };
  globalThis.fetch = (async (request: Request) => {
    const path = new URL(request.url).pathname;
    const text = request.method === "GET" ? "" : await request.text();
    state.sent.push({ call: `${request.method} ${path}`, body: text ? JSON.parse(text) : null });
    const answer = state.answers[`${request.method} ${path}`] ?? { status: 404, body: { error: { code: "NOT_FOUND", message: "-" } } };
    return new Response(JSON.stringify(answer.body), { status: answer.status, headers: { "content-type": "application/json" } });
  }) as typeof fetch;
  return state;
});

import { QueryClient, VueQueryPlugin } from "@tanstack/vue-query";

import SubscriptionTab from "@/modules/subscriptions/views/SubscriptionTab.vue";
import type { MySubscription } from "@/modules/subscriptions/api";

import { mountWithApp } from "../../helpers/mount";

const GIB = 1024 ** 3;
/** Intl puts a narrow no-break space between number and unit. */
const spaced = (text: string | undefined) => (text ?? "").replace(/\s/gu, " ");
const MIB = 1024 ** 2;

const KEYS = [
  ["media.fileBytes.image", "bytes", 50 * MIB, 100 * MIB, 100 * MIB],
  ["media.fileBytes.document", "bytes", 50 * MIB, 100 * MIB, 100 * MIB],
  ["media.fileBytes.audio", "bytes", 100 * MIB, 100 * MIB, 100 * MIB],
  ["media.fileBytes.video", "bytes", 100 * MIB, 100 * MIB, 100 * MIB],
  ["media.fileBytes.text", "bytes", 5 * MIB, 10 * MIB, 10 * MIB],
  ["media.campaignBytes", "bytes", 5 * GIB, 15 * GIB, 25 * GIB],
  ["media.accountBytes", "bytes", 10 * GIB, 30 * GIB, 75 * GIB],
  ["media.openUploads", "count", 5, 5, 10],
] as const;

function subscription(plan: MySubscription["plan"], expiresAt: string | null = null): MySubscription {
  const column = plan === "FREE" ? 2 : plan === "PLUS" ? 3 : 4;
  return {
    plan,
    source: plan === "FREE" ? null : "MANUAL",
    expiresAt,
    entitlements: KEYS.map((row) => ({
      key: row[0],
      unit: row[1],
      value: row[column],
      used: row[0] === "media.accountBytes" ? 9 * GIB : row[0] === "media.openUploads" ? 1 : null,
      campaigns:
        row[0] === "media.campaignBytes"
          ? [
              { campaignId: "c1", name: "Die Schatten von Elaria", archived: false, used: 2 * GIB },
              { campaignId: "c2", name: "Alte Pfade", archived: true, used: 7 * GIB },
            ]
          : null,
    })),
    plans: (["FREE", "PLUS", "PRO"] as const).map((each, index) => ({
      plan: each,
      values: KEYS.map((row) => ({ key: row[0], value: [row[2], row[3], row[4]][index]! })),
    })),
  };
}

async function open(body: MySubscription) {
  server.answers["GET /api/v1/me/subscription"] = { status: 200, body };
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const { wrapper } = await mountWithApp(SubscriptionTab, { global: { plugins: [[VueQueryPlugin, { queryClient }]] } });
  await vi.waitFor(async () => {
    await flushPromises();
    expect(wrapper.text()).toContain("Abos im Vergleich");
  });
  return wrapper;
}

afterEach(() => {
  server.answers = {};
  server.sent = [];
  document.body.innerHTML = "";
});

describe("own plan", () => {
  it("names the plan, shows the usage per account and per own campaign, archived ones marked", async () => {
    const wrapper = await open(subscription("FREE"));

    expect(wrapper.text()).toContain("Das kostenlose Abo");
    const meters = wrapper.findAll('[role="meter"]');
    expect(meters.map((meter) => meter.attributes("aria-label"))).toEqual([
      "Speicher für deine Kampagnen und deine Bibliothek",
      "Gleichzeitige Uploads",
      "Die Schatten von Elaria",
      "Alte Pfade",
    ]);
    expect(spaced(meters[0]!.attributes("aria-valuetext"))).toBe("9 GB von 10 GB");
    expect(wrapper.text()).toContain("Archiviert");
  });

  it("compares every plan with the own one marked, all values from the answer", async () => {
    const wrapper = await open(subscription("PLUS", "2027-01-31T12:00:00.000Z"));

    expect(wrapper.text()).toContain("Läuft bis 31. Januar 2027");
    const head = wrapper.findAll("thead th").map((cell) => cell.text());
    expect(head).toEqual(["Was", "Free", "Plus Dein Abo", "Pro"]);
    const storage = wrapper.findAll("tbody tr").find((row) => row.text().startsWith("Speicher für deine"));
    expect(storage!.findAll("td").map((cell) => spaced(cell.text()))).toEqual(["10 GB", "30 GB", "75 GB"]);
  });

  it("offers no change of plan in the test phase and greys the comparison out", async () => {
    const wrapper = await open(subscription("FREE"));

    const change = wrapper.findAll("button").find((button) => button.text() === "Abo ändern");
    expect(change!.attributes("disabled")).toBeDefined();
    expect(wrapper.text()).toContain("In der Testphase vergibt das Team die Abos.");
    expect(wrapper.text()).toContain("größere vergibt das Team an ausgewählte Testpersonen");
    expect(wrapper.find(".is-test-phase").text()).toContain("Abos im Vergleich");
    // No billing terms are promised before paid plans exist.
    expect(wrapper.text()).not.toContain("abgerechnet");
  });
});

describe("writable campaigns over the plan", () => {
  const over = {
    limit: 1,
    campaigns: [
      { campaignId: "11111111-1111-4111-8111-111111111111", name: "Alte Pfade", kept: false, readOnly: false },
      { campaignId: "22222222-2222-4222-8222-222222222222", name: "Die Schatten von Elaria", kept: false, readOnly: true },
    ],
  };

  it("stays away while the plan has room", async () => {
    server.answers["GET /api/v1/me/writable-campaigns"] = { status: 200, body: { limit: 3, campaigns: over.campaigns } };
    const wrapper = await open(subscription("FREE"));
    await flushPromises();

    expect(wrapper.text()).not.toContain("Beschreibbare Kampagnen");
  });

  it("lets the owner keep another campaign writable, at most as many as the plan allows", async () => {
    server.answers["GET /api/v1/me/writable-campaigns"] = { status: 200, body: over };
    server.answers["PUT /api/v1/me/writable-campaigns"] = {
      status: 200,
      body: {
        limit: 1,
        campaigns: [
          { ...over.campaigns[1], kept: true, readOnly: false },
          { ...over.campaigns[0], readOnly: true },
        ],
      },
    };
    const wrapper = await open(subscription("FREE"));
    await vi.waitFor(async () => {
      await flushPromises();
      expect(wrapper.text()).toContain("Beschreibbare Kampagnen");
    });

    const boxes = wrapper.findAll<HTMLInputElement>("input[type=checkbox]");
    expect(boxes.map((box) => box.element.checked)).toEqual([true, false]);
    // Full: the other one waits until a place is free.
    expect(boxes[1]!.element.disabled).toBe(true);

    await boxes[0]!.setValue(false);
    await boxes[1]!.setValue(true);
    await wrapper.find("form[data-track='subscription.writable']").trigger("submit");
    await vi.waitFor(async () => {
      await flushPromises();
      expect(wrapper.text()).toContain("Deine Auswahl ist gespeichert.");
    });

    expect(server.sent.find((request) => request.call === "PUT /api/v1/me/writable-campaigns")?.body).toEqual({
      campaignIds: [over.campaigns[1]!.campaignId],
    });
  });
});
