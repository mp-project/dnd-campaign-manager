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

import ItemDialog from "@/modules/items/components/ItemDialog.vue";

import { mountWithApp } from "../../helpers/mount";

const CAMPAIGN = "11111111-1111-4111-8111-111111111111";
const ITEM = "22222222-2222-4222-8222-222222222222";
const ITEM_CALL = `GET /api/v1/campaigns/${CAMPAIGN}/catalog/items/${ITEM}`;

/** A longsword +1 as the server sends it; only what the dialog reads matters. */
function longsword(view: "FULL" | "PLAYER") {
  return {
    view,
    id: ITEM,
    assetId: ITEM,
    scope: "CAMPAIGN",
    name: "Langschwert der Wacht",
    summary: "Eine Klinge gegen Untote.",
    code: "langschwert-der-wacht",
    category: "WEAPON",
    costAmount: 750,
    costCurrency: "GP",
    weight: 3,
    isMagical: true,
    isStackable: false,
    rarity: "RARE",
    attunementMode: "REQUIRED",
    attunementPrerequisite: null,
    weaponCategory: "MARTIAL",
    weaponCombatType: "MELEE",
    damageDiceCount: 1,
    damageDiceFaces: 8,
    damageFixed: null,
    damageType: "SLASHING",
    versatileDiceFaces: 10,
    weaponProperties: ["VERSATILE"],
    effects: [
      {
        key: "radiant",
        label: null,
        activation: "ATTUNED",
        chargeCost: 0,
        condition: null,
        payload: { type: "DAMAGE", damageType: "RADIANT", dice: { count: { type: "CONST", value: 1 }, faces: 6 } },
        displayOrder: 0,
      },
    ],
    featureGrants: [],
    spells: [],
    recharge: null,
    sentience: null,
    rangeNormal: null,
    rangeLong: null,
    masteryProperty: "SAP",
    armorCategory: null,
    baseArmorClass: null,
    dexterityMode: null,
    dexterityCap: null,
    strengthRequirement: null,
    stealthDisadvantage: false,
    magicBonus: 1,
    chargesMaximum: null,
    descriptionHtml: "<p>Geschmiedet in Grauhafen.</p>",
    selectable: true,
    ...(view === "FULL" ? { status: "ACTIVE", gmNotesHtml: "<p>Der Fluch erwacht bei Vollmond.</p>" } : {}),
  };
}

async function open(view: "FULL" | "PLAYER") {
  server.answers[ITEM_CALL] = { status: 200, body: longsword(view) };
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  document.body.innerHTML = '<div id="overlay-host"></div>';
  const { wrapper } = await mountWithApp(ItemDialog, {
    props: { modelValue: true, campaignId: CAMPAIGN, itemId: ITEM },
    global: { plugins: [[VueQueryPlugin, { queryClient }]] },
    attachTo: document.body,
  });
  await vi.waitFor(async () => {
    await flushPromises();
    expect(document.body.textContent).toContain("Langschwert der Wacht");
  });
  return wrapper;
}

afterEach(() => {
  server.answers = {};
  document.body.innerHTML = "";
});

describe("ItemDialog", () => {
  it("shows the values of a weapon in German terms", async () => {
    await open("PLAYER");
    const text = (document.body.textContent ?? "").replace(/\s+/gu, " ");

    expect(text).toContain("Waffe");
    expect(text).toContain("Selten");
    expect(text).toContain("Erfordert Einstimmung");
    expect(text).toContain("1W6 Gleißend");
    expect(text).toContain("Wenn eingestimmt");
    expect(text).toContain("750 GM");
    expect(text).toContain("3 Pfd.");
    expect(text).toContain("Kriegswaffe, Nahkampf");
    expect(text).toContain("1W8");
    expect(text).toContain("Hieb · Vielseitig: 1W10");
    expect(text).toContain("Auslaugen");
    expect(text).toContain("+1");
    expect(text).toContain("Geschmiedet in Grauhafen.");
    expect(text).not.toContain("Nur für die Spielleitung");
  });

  it("shows the game master's notes only in the full view", async () => {
    await open("FULL");

    expect(document.body.textContent).toContain("Nur für die Spielleitung");
    expect(document.body.textContent).toContain("Der Fluch erwacht bei Vollmond.");
  });
});
