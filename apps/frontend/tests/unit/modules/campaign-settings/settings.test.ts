import { flushPromises } from "@vue/test-utils";
import { afterEach, describe, expect, it, vi } from "vitest";

// The API client keeps the fetch it finds when it is created, so the fake server comes first.
const server = vi.hoisted(() => {
  const state = {
    answers: {} as Record<string, { status: number; body?: unknown }>,
    calls: [] as Array<{ method: string; path: string; query: string; body: unknown }>,
  };
  globalThis.fetch = (async (request: Request) => {
    const url = new URL(request.url);
    const text = await request.text();
    state.calls.push({ method: request.method, path: url.pathname, query: url.search, body: text ? JSON.parse(text) : null });
    const answer = state.answers[`${request.method} ${url.pathname}${url.search}`] ??
      state.answers[`${request.method} ${url.pathname}`] ?? { status: 404, body: { error: { code: "NOT_FOUND", message: "-" } } };
    return new Response(answer.body === undefined ? null : JSON.stringify(answer.body), {
      status: answer.status,
      headers: { "content-type": "application/json" },
    });
  }) as typeof fetch;
  return state;
});

import { toRefSegment } from "@dnd/contracts";
import { QueryClient, VueQueryPlugin } from "@tanstack/vue-query";
import { type Component, defineComponent, h } from "vue";
import { createMemoryHistory, createRouter, viewDepthKey } from "vue-router";

import { frontendModules } from "@/app/modules";
import { buildRoutes } from "@/app/router";
import { campaignKey, meKey } from "@/core/api/queryClient";
import { lastCampaignId, rememberCampaign, useCurrentCampaign } from "@/core/campaign/campaign";
import ArchivedCampaignsCard from "@/modules/campaigns/components/ArchivedCampaignsCard.vue";
import DistanceInput from "@/modules/campaign-settings/components/DistanceInput.vue";
import WeightInput from "@/modules/campaign-settings/components/WeightInput.vue";
import { useWeight } from "@/modules/campaign-settings/weight";
import GeneralTab from "@/modules/campaign-settings/views/GeneralTab.vue";
import TableRulesTab from "@/modules/campaign-settings/views/TableRulesTab.vue";
import RulebookView from "@/modules/ruleset/views/RulebookView.vue";

import { mountWithApp } from "../../helpers/mount";

const CAMPAIGN_ID = "3f1c2d4e-5a6b-4c7d-8e9f-0a1b2c3d4e5f";
const SEGMENT = toRefSegment(CAMPAIGN_ID, "elaria");
const CAMPAIGN = {
  id: CAMPAIGN_ID,
  version: 4,
  slug: "elaria",
  name: "Die Schatten von Elaria",
  description: "Nebel über Grauhafen",
  status: "ACTIVE",
  archivedAt: null,
  readOnly: null,
  rulesetId: "r1",
  role: "OWNER",
  effectivePermissions: ["campaignSettings.update", "campaigns.archive", "campaigns.purge"],
};
const RULES = {
  houseRules: "Kritische Treffer **verdoppeln** die Würfel.",
  houseRulesHtml: "<p>Kritische Treffer <strong>verdoppeln</strong> die Würfel.</p>",
  lines: ["Gewalt gegen Kinder"],
  veils: [],
  safetyTools: ["X_CARD"],
  notes: "",
};

async function open(component: Component, url: string, campaign: object = CAMPAIGN) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  queryClient.setQueryData(meKey("profile"), { id: "u1", displayName: "Mira", effectiveGlobalPermissions: [] });
  queryClient.setQueryData(campaignKey(CAMPAIGN_ID, "detail"), campaign);
  const router = createRouter({ history: createMemoryHistory(), routes: buildRoutes(frontendModules) });
  await router.push(url);
  const { wrapper } = await mountWithApp(component, {
    router,
    global: { plugins: [[VueQueryPlugin, { queryClient }]], provide: { [viewDepthKey as symbol]: router.currentRoute.value.matched.length } },
  });
  await flushPromises();
  return { wrapper, router };
}

const button = (label: string) =>
  [...document.body.querySelectorAll<HTMLButtonElement>("button")].find((entry) => entry.textContent?.trim() === label);

afterEach(() => {
  server.calls.length = 0;
  server.answers = {};
  document.body.replaceChildren();
});

describe("campaign settings", () => {
  it("saves the status at once and the name with the button, each with the campaign's version", async () => {
    server.answers["GET /api/v1/ruleset"] = { status: 200, body: { data: [{ id: "r1", name: "D&D 5e (2024)" }] } };
    server.answers[`PATCH /api/v1/campaigns/${CAMPAIGN_ID}`] = { status: 200, body: { ...CAMPAIGN, status: "PAUSED" } };
    // After saving, the campaign loads again.
    server.answers[`GET /api/v1/campaigns/${CAMPAIGN_ID}`] = { status: 200, body: { ...CAMPAIGN, version: 5, status: "PAUSED" } };
    const { wrapper } = await open(GeneralTab, `/k/${SEGMENT}/einstellungen/allgemein`);

    expect(wrapper.text()).toContain("D&D 5e (2024)");
    [...document.body.querySelectorAll<HTMLElement>("[role=radio], button")].find((entry) => entry.textContent?.trim() === "Pausiert")!.click();
    await flushPromises();

    const patches = () => server.calls.filter((call) => call.method === "PATCH").map((call) => call.body);
    expect(patches()).toEqual([{ status: "PAUSED", expectedVersion: 4 }]);
    expect(wrapper.text()).toContain("Gespeichert");

    server.answers[`GET /api/v1/campaigns/${CAMPAIGN_ID}`] = {
      status: 200,
      body: { ...CAMPAIGN, version: 6, status: "PAUSED", name: "Die Schatten von Elaria II" },
    };
    await wrapper.find("input").setValue("Die Schatten von Elaria II");
    await flushPromises();
    expect(patches()).toHaveLength(1);
    await wrapper.find("form").trigger("submit");
    await flushPromises();

    // Against the version the status left, and only the name.
    expect(patches()[1]).toEqual({ name: "Die Schatten von Elaria II", expectedVersion: 5 });
    expect(wrapper.text()).toContain("Die Kampagne ist gespeichert.");
  });

  it("saves the units at once, and distance fields then take metres while the form keeps feet", async () => {
    const SETTINGS = { campaignId: CAMPAIGN_ID, version: 0, tableRules: RULES, playerRights: { shareNotes: true, changeHitPoints: true }, units: { distance: "FEET" }, gameTable: { view: "BOOK" }, contentFilter: { language: null } };
    server.answers["GET /api/v1/ruleset"] = { status: 200, body: { data: [] } };
    server.answers[`GET /api/v1/campaigns/${CAMPAIGN_ID}/settings`] = { status: 200, body: SETTINGS };
    server.answers[`PATCH /api/v1/campaigns/${CAMPAIGN_ID}/settings/units`] = { status: 200, body: { ...SETTINGS, version: 1, units: { distance: "METRES" } } };
    const { wrapper } = await open(GeneralTab, `/k/${SEGMENT}/einstellungen/allgemein`);

    expect(wrapper.text()).toContain("Maßeinheiten");
    [...document.body.querySelectorAll<HTMLElement>("[role=radio]")].find((entry) => entry.textContent?.trim() === "Meter")!.click();
    await flushPromises();
    expect(server.calls.filter((call) => call.method === "PATCH").map((call) => call.body)).toEqual([{ distance: "METRES", expectedVersion: 0 }]);
    wrapper.unmount();

    let feet = "30";
    const Host = defineComponent({
      setup: () => () => h(DistanceInput, { modelValue: feet, "onUpdate:modelValue": (value: string) => (feet = value) }),
    });
    server.answers[`GET /api/v1/campaigns/${CAMPAIGN_ID}/settings`] = { status: 200, body: { ...SETTINGS, units: { distance: "METRES" } } };
    const field = await open(Host, `/k/${SEGMENT}/einstellungen/allgemein`);
    const input = field.wrapper.find("input");
    expect((input.element as HTMLInputElement).value).toBe("9");
    expect(field.wrapper.text()).toContain("m");
    await input.setValue("9,5");
    expect(feet).toBe("32");
    // What was typed stays while it means the same distance.
    expect((input.element as HTMLInputElement).value).toBe("9,5");
  });

  it("saves the weight unit by itself, and weights then show and are taken in kilograms", async () => {
    const SETTINGS = { campaignId: CAMPAIGN_ID, version: 3, tableRules: RULES, playerRights: { shareNotes: true, changeHitPoints: true }, units: { distance: "METRES", weight: "POUNDS" }, gameTable: { view: "BOOK" }, contentFilter: { language: null } };
    const metric = { ...SETTINGS, version: 4, units: { distance: "METRES", weight: "KILOGRAMS" } };
    server.answers["GET /api/v1/ruleset"] = { status: 200, body: { data: [] } };
    server.answers[`GET /api/v1/campaigns/${CAMPAIGN_ID}/settings`] = { status: 200, body: SETTINGS };
    server.answers[`PATCH /api/v1/campaigns/${CAMPAIGN_ID}/settings/units`] = { status: 200, body: metric };
    const { wrapper } = await open(GeneralTab, `/k/${SEGMENT}/einstellungen/allgemein`);
    [...document.body.querySelectorAll<HTMLElement>("[role=radio]")].find((entry) => entry.textContent?.trim() === "Kilogramm")!.click();
    await flushPromises();
    expect(server.calls.filter((call) => call.method === "PATCH").map((call) => call.body)).toEqual([{ weight: "KILOGRAMS", expectedVersion: 3 }]);
    wrapper.unmount();

    let pounds = "3";
    const Host = defineComponent({
      setup: () => {
        const weight = useWeight();
        return () => [h("p", weight.format(0.25)), h(WeightInput, { modelValue: pounds, "onUpdate:modelValue": (value: string) => (pounds = value) })];
      },
    });
    server.answers[`GET /api/v1/campaigns/${CAMPAIGN_ID}/settings`] = { status: 200, body: metric };
    const field = await open(Host, `/k/${SEGMENT}/einstellungen/allgemein`);
    expect(field.wrapper.text()).toContain("0,125 kg");
    const input = field.wrapper.find("input");
    expect((input.element as HTMLInputElement).value).toBe("1,5");
    await input.setValue("2,25");
    expect(pounds).toBe("4.5");
  });

  it("saves at once how the game table looks", async () => {
    const SETTINGS = { campaignId: CAMPAIGN_ID, version: 2, tableRules: RULES, units: { distance: "FEET" }, gameTable: { view: "BOOK" }, contentFilter: { language: null } };
    server.answers["GET /api/v1/ruleset"] = { status: 200, body: { data: [] } };
    server.answers[`GET /api/v1/campaigns/${CAMPAIGN_ID}/settings`] = { status: 200, body: SETTINGS };
    const path = `/api/v1/campaigns/${CAMPAIGN_ID}/settings/game-table`;
    server.answers[`PATCH ${path}`] = { status: 200, body: { ...SETTINGS, version: 3, gameTable: { view: "SCROLL" } } };
    await open(GeneralTab, `/k/${SEGMENT}/einstellungen/allgemein`);

    [...document.body.querySelectorAll<HTMLElement>("[role=radio]")].find((entry) => entry.textContent?.trim() === "Scrollen")!.click();
    await flushPromises();
    expect(server.calls.filter((call) => call.method === "PATCH")).toMatchObject([{ path, body: { view: "SCROLL", expectedVersion: 2 } }]);
  });

  it("archives the campaign after asking and leads to the dashboard", async () => {
    server.answers["GET /api/v1/ruleset"] = { status: 200, body: { data: [] } };
    server.answers[`DELETE /api/v1/campaigns/${CAMPAIGN_ID}`] = { status: 204 };
    const { router } = await open(GeneralTab, `/k/${SEGMENT}/einstellungen/allgemein`);

    button("Kampagne archivieren")!.click();
    await flushPromises();
    expect(document.body.querySelector("[role=dialog]")?.textContent).toContain("„Die Schatten von Elaria“ verschwindet aus den Listen");
    expect(server.calls.some((call) => call.method === "DELETE")).toBe(false);

    [...document.body.querySelectorAll<HTMLButtonElement>("[role=dialog] button")].find((entry) => entry.textContent?.trim() === "Kampagne archivieren")!.click();
    await flushPromises();
    expect(server.calls.some((call) => call.method === "DELETE" && call.path === `/api/v1/campaigns/${CAMPAIGN_ID}`)).toBe(true);
    await vi.waitFor(() => expect(router.currentRoute.value.path).toBe("/dashboard"));
  });

  it("deletes the campaign for good only after its name was typed", async () => {
    server.answers["GET /api/v1/ruleset"] = { status: 200, body: { data: [] } };
    server.answers[`POST /api/v1/campaigns/${CAMPAIGN_ID}/purge`] = { status: 204 };
    rememberCampaign(CAMPAIGN_ID);
    const { wrapper, router } = await open(GeneralTab, `/k/${SEGMENT}/einstellungen/allgemein`);

    expect(wrapper.text()).toContain("Gefahrenzone");
    expect(wrapper.text()).toContain("lässt sich nicht wiederherstellen");
    button("Kampagne endgültig löschen")!.click();
    await flushPromises();

    const dialog = document.body.querySelector<HTMLElement>("[role=dialog]")!;
    const confirm = () =>
      [...dialog.querySelectorAll<HTMLButtonElement>("button")].find((entry) => entry.textContent?.trim() === "Endgültig löschen")!;
    const input = dialog.querySelector<HTMLInputElement>("input")!;

    expect(dialog.textContent).toContain("nicht rückgängig");
    expect(confirm().disabled).toBe(true);
    input.value = "Die Schatten";
    input.dispatchEvent(new Event("input"));
    await flushPromises();
    expect(confirm().disabled).toBe(true);

    input.value = "Die Schatten von Elaria";
    input.dispatchEvent(new Event("input"));
    await flushPromises();
    confirm().click();
    await flushPromises();

    expect(server.calls.find((call) => call.method === "POST")).toMatchObject({
      path: `/api/v1/campaigns/${CAMPAIGN_ID}/purge`,
      body: { confirmName: "Die Schatten von Elaria" },
    });
    expect(lastCampaignId.value).toBeNull();
    await vi.waitFor(() => expect(router.currentRoute.value.path).toBe("/dashboard"));
  });

  it("explains a refused name when the campaign was renamed meanwhile", async () => {
    server.answers["GET /api/v1/ruleset"] = { status: 200, body: { data: [] } };
    server.answers[`POST /api/v1/campaigns/${CAMPAIGN_ID}/purge`] = {
      status: 400,
      body: { error: { code: "VALIDATION_ERROR", message: "-", details: { reason: "confirmName" } } },
    };
    await open(GeneralTab, `/k/${SEGMENT}/einstellungen/allgemein`);

    button("Kampagne endgültig löschen")!.click();
    await flushPromises();
    const dialog = document.body.querySelector<HTMLElement>("[role=dialog]")!;
    const input = dialog.querySelector<HTMLInputElement>("input")!;
    input.value = "Die Schatten von Elaria";
    input.dispatchEvent(new Event("input"));
    await flushPromises();
    [...dialog.querySelectorAll<HTMLButtonElement>("button")].find((entry) => entry.textContent?.trim() === "Endgültig löschen")!.click();
    await flushPromises();

    expect(dialog.textContent).toContain("Die Kampagne wurde inzwischen umbenannt.");
    expect(input.value).toBe("");
  });

  it("shows no danger zone without the right to delete", async () => {
    server.answers["GET /api/v1/ruleset"] = { status: 200, body: { data: [] } };
    const { wrapper } = await open(GeneralTab, `/k/${SEGMENT}/einstellungen/allgemein`, {
      ...CAMPAIGN,
      role: "EDITOR",
      effectivePermissions: ["campaignSettings.update"],
    });

    expect(wrapper.text()).not.toContain("Gefahrenzone");
  });

  it("writes the table rules part by part, one entry per line", async () => {
    server.answers[`GET /api/v1/campaigns/${CAMPAIGN_ID}/settings`] = {
      status: 200,
      body: { campaignId: CAMPAIGN_ID, version: 2, tableRules: RULES },
    };
    server.answers[`PATCH /api/v1/campaigns/${CAMPAIGN_ID}/settings/table-rules`] = {
      status: 200,
      body: { campaignId: CAMPAIGN_ID, version: 3, tableRules: { ...RULES, veils: ["Folter", "Spinnen"] } },
    };
    const { wrapper } = await open(TableRulesTab, `/k/${SEGMENT}/einstellungen/tischregeln`);

    // The house rules are a rich text editor now; the textareas are notes, lines and veils.
    const veils = wrapper.findAll("textarea")[2]!;
    await veils.setValue("Folter\n\n  Spinnen  ");
    await wrapper.find("form").trigger("submit");
    await flushPromises();

    expect(server.calls.find((call) => call.method === "PATCH")?.body).toEqual({ veils: ["Folter", "Spinnen"], expectedVersion: 2 });
    expect(wrapper.text()).toContain("Die Tischregeln sind gespeichert.");
  });

  it("shows players the table rules with the safety tools explained", async () => {
    server.answers[`GET /api/v1/campaigns/${CAMPAIGN_ID}/settings`] = {
      status: 200,
      body: { campaignId: CAMPAIGN_ID, version: 2, tableRules: RULES },
    };
    const { wrapper } = await open(RulebookView, `/k/${SEGMENT}/spiel/regelwerk?kapitel=tischregeln`);

    expect(wrapper.find("strong").text()).toBe("verdoppeln");
    expect(wrapper.text()).toContain("Gewalt gegen Kinder");
    expect(wrapper.text()).toContain("X-Karte");
    expect(wrapper.text()).not.toContain("Veils");
  });

  it("shows an archived campaign's settings without saving or archiving", async () => {
    server.answers["GET /api/v1/ruleset"] = { status: 200, body: { data: [] } };
    const { wrapper } = await open(GeneralTab, `/k/${SEGMENT}/einstellungen/allgemein`, {
      ...CAMPAIGN,
      archivedAt: "2026-11-28T10:00:00.000Z", readOnly: "ARCHIVED",
    });

    expect(button("Allgemeines speichern")).toBeUndefined();
    expect(button("Kampagne archivieren")).toBeUndefined();
    expect(wrapper.find("input").exists()).toBe(true);
  });

  it("forgets an archived campaign as the remembered one", async () => {
    rememberCampaign(CAMPAIGN_ID);
    let current: ReturnType<typeof useCurrentCampaign> | undefined;
    const Probe = defineComponent({
      setup() {
        current = useCurrentCampaign();
        return () => h("div");
      },
    });
    await open(Probe, "/dashboard", { ...CAMPAIGN, archivedAt: "2026-11-28T10:00:00.000Z", readOnly: "ARCHIVED" });

    expect(current?.campaign.value).toBeNull();
    expect(lastCampaignId.value).toBeNull();
  });

  it("brings an archived campaign back from the dashboard", async () => {
    server.answers["GET /api/v1/campaigns?archived=true&limit=100"] = {
      status: 200,
      body: { data: [{ ...CAMPAIGN, archivedAt: "2026-11-28T10:00:00.000Z", readOnly: "ARCHIVED" }], pageInfo: { limit: 100, nextCursor: null } },
    };
    server.answers[`POST /api/v1/campaigns/${CAMPAIGN_ID}/restore`] = { status: 204 };
    const { wrapper } = await open(ArchivedCampaignsCard, "/dashboard");

    expect(wrapper.text()).toContain("Archiviert am 28.11.2026");
    button("Wiederherstellen")!.click();
    await flushPromises();
    expect(server.calls.some((call) => call.method === "POST" && call.path === `/api/v1/campaigns/${CAMPAIGN_ID}/restore`)).toBe(true);
  });

  it("offers the game master to delete an archived campaign for good", async () => {
    server.answers["GET /api/v1/campaigns?archived=true&limit=100"] = {
      status: 200,
      body: { data: [{ ...CAMPAIGN, archivedAt: "2026-11-28T10:00:00.000Z", readOnly: "ARCHIVED" }], pageInfo: { limit: 100, nextCursor: null } },
    };
    await open(ArchivedCampaignsCard, "/dashboard");

    button("Endgültig löschen")!.click();
    await flushPromises();

    expect(document.body.querySelector("[role=dialog]")?.textContent).toContain("„Die Schatten von Elaria“ wird mit allen Inhalten");
  });
});
