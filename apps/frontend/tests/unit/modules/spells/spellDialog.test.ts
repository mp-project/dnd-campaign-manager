import { flushPromises } from "@vue/test-utils";
import { afterEach, describe, expect, it, vi } from "vitest";

// The API client keeps the fetch it finds when it is created, so the fake server comes first.
const server = vi.hoisted(() => {
  const state = { answers: {} as Record<string, { status: number; body?: unknown }> };
  globalThis.fetch = (async (request: Request) => {
    const path = new URL(request.url).pathname;
    const answer = state.answers[`${request.method} ${path}`] ?? { status: 404, body: { error: { code: "NOT_FOUND", message: "-" } } };
    return new Response(JSON.stringify(answer.body), { status: answer.status, headers: { "content-type": "application/json" } });
  }) as typeof fetch;
  return state;
});

import { QueryClient, VueQueryPlugin } from "@tanstack/vue-query";

import SpellDialog from "@/modules/spells/components/SpellDialog.vue";

import { mountWithApp } from "../../helpers/mount";

const CAMPAIGN = "11111111-1111-4111-8111-111111111111";
const SPELL = "22222222-2222-4222-8222-222222222222";
const LIST = "33333333-3333-4333-8333-333333333333";
const base = `/api/v1/campaigns/${CAMPAIGN}/catalog/spells/${SPELL}`;

/** A fireball as the server sends it; only what the dialog reads matters. */
function fireball(view: "FULL" | "PLAYER") {
  return {
    view,
    id: SPELL,
    assetId: SPELL,
    scope: "CAMPAIGN",
    name: "Feuerball",
    summary: "Eine Kugel aus Flammen.",
    code: "fireball",
    level: 3,
    school: "EVOCATION",
    isRitual: false,
    castingTimeType: "ACTION",
    castingTimeAmount: 1,
    castingTrigger: null,
    rangeType: "DISTANCE",
    rangeDistance: 150,
    rangeUnit: "FEET",
    durationType: "INSTANTANEOUS",
    durationAmount: null,
    durationUnit: null,
    requiresConcentration: false,
    componentVerbal: true,
    componentSomatic: true,
    componentMaterial: true,
    materials: [{ description: "Eine Kugel aus Fledermausdung und Schwefel", costAmount: null, currency: null, consumed: false, replaceableByFocus: true }],
    requirements: [],
    targets: [{ key: "blast", targetType: "AREA", minimumCount: null, maximumCount: null, area: { shape: "SPHERE", size: 20, unit: "FEET", height: null, width: null }, description: null }],
    choices: [],
    scalingTracks: [],
    effects: [],
    sections: [],
    spellListIds: [],
    descriptionHtml: "<p>Ein heller Strahl schießt hervor.</p>",
    higherLevelDescriptionHtml: "<p>1W6 mehr je Grad über 3.</p>",
    selectable: true,
    ...(view === "FULL" ? { status: "DRAFT" } : {}),
  };
}

async function open(view: "FULL" | "PLAYER") {
  server.answers[`GET ${base}`] = { status: 200, body: fireball(view) };
  server.answers[`GET ${base}/lists`] = { status: 200, body: { lists: [{ id: LIST, assetId: LIST, name: "Magier", code: "wizard", membership: "ENTRY" }] } };
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  document.body.innerHTML = '<div id="overlay-host"></div>';
  await mountWithApp(SpellDialog, {
    props: { modelValue: true, campaignId: CAMPAIGN, spellId: SPELL },
    global: { plugins: [[VueQueryPlugin, { queryClient }]] },
    attachTo: document.body,
  });
  await vi.waitFor(async () => {
    await flushPromises();
    expect(document.body.textContent).toContain("Magier");
  });
}

afterEach(() => {
  server.answers = {};
  document.body.innerHTML = "";
});

describe("SpellDialog", () => {
  it("shows how the spell is cast, in German terms", async () => {
    await open("PLAYER");
    const text = (document.body.textContent ?? "").replace(/\s+/gu, " ");

    expect(text).toContain("Grad 3 · Hervorrufung");
    expect(text).toContain("1 Aktion");
    expect(text).toContain("150 Fuß");
    expect(text).toContain("V, G, M");
    expect(text).toContain("Unmittelbar");
    expect(text).toContain("Fledermausdung");
    expect(text).toContain("durch Fokus ersetzbar");
    expect(text).toContain("Bereich · Kugel (20 Fuß)");
    expect(text).toContain("Auf höheren Graden");
    expect(text).toContain("Ein heller Strahl schießt hervor.");
    expect(text).not.toContain("Entwurf");
  });

  it("shows the status only in the full view", async () => {
    await open("FULL");

    expect(document.body.textContent).toContain("Entwurf");
  });
});
