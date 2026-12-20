import { flushPromises } from "@vue/test-utils";
import { afterEach, describe, expect, it, vi } from "vitest";

// The API client keeps the fetch it finds when it is created, so the fake server comes first.
const server = vi.hoisted(() => {
  const state = {
    answers: {} as Record<string, { status: number; body?: unknown }>,
    calls: [] as Array<{ method: string; path: string; body: unknown }>,
  };
  globalThis.fetch = (async (request: Request) => {
    const url = new URL(request.url);
    const path = url.pathname;
    const text = await request.text();
    state.calls.push({ method: request.method, path, body: text ? JSON.parse(text) : null });
    const answer = state.answers[`${request.method} ${path}${url.search}`] ??
      state.answers[`${request.method} ${path}`] ?? { status: 404, body: { error: { code: "NOT_FOUND", message: "-" } } };
    return new Response(answer.body === undefined ? null : JSON.stringify(answer.body), {
      status: answer.status,
      headers: { "content-type": "application/json" },
    });
  }) as typeof fetch;
  return state;
});

import { toRefSegment } from "@dnd/contracts";
import { QueryClient, VueQueryPlugin } from "@tanstack/vue-query";
import type { Component } from "vue";
import { createMemoryHistory, createRouter, viewDepthKey } from "vue-router";

import { buildRoutes } from "@/app/router";
import type { Campaign } from "@/core/campaign/campaign";
import { authModule } from "@/modules/auth";
import { campaignsModule } from "@/modules/campaigns";
import { charactersModule } from "@/modules/characters";
import { chronicleModule } from "@/modules/chronicle";
import { contentSharesModule } from "@/modules/content-shares";
import { questsModule } from "@/modules/quests";
import { sessionsModule } from "@/modules/sessions";
import CampaignOverviewView from "@/modules/campaigns/views/CampaignOverviewView.vue";
import DashboardView from "@/modules/campaigns/views/DashboardView.vue";
import PlayerOverviewView from "@/modules/campaigns/views/PlayerOverviewView.vue";

import { mountWithApp } from "../../helpers/mount";
import { chooseOption } from "../../helpers/select";

const RULESET = { id: "11111111-1111-4111-8111-111111111111", name: "D&D 5e (2024)", description: "SRD 5.2", status: "ACTIVE" };

function campaign(id: string, name: string, role: Campaign["role"]): Campaign {
  return {
    id,
    version: 1,
    createdAt: "2026-11-01T10:00:00Z",
    updatedAt: "2026-11-01T10:00:00Z",
    deletedAt: null,
    createdBy: "u1",
    updatedBy: null,
    ownerUserId: "u1",
    rulesetId: RULESET.id,
    kind: "CAMPAIGN",
    name,
    slug: name.toLowerCase().replaceAll(" ", "-"),
    description: null,
    descriptionHtml: null,
    status: "ACTIVE",
    currentGameDay: 12,
    longRestCount: 3,
    archivedAt: null,
    isOwner: role === "OWNER",
    role,
    effectivePermissions: [],
    readOnly: null,
  };
}

function quest(id: string, name: string, state: string, progress: { done: number; total: number }) {
  return { view: "PLAYER", id, assetId: `a-${id}`, name, summary: null, type: "MAIN", state, giverAssetId: null, handInAssetId: null, locationAssetId: null, rewards: {}, repeatable: false, maxRuns: null, run: 1, progress, references: [], updatedAt: "2026-12-01T00:00:00Z" };
}

const ELARIA = campaign("3f1c2d4e-5a6b-4c7d-8e9f-0a1b2c3d4e5f", "Die Schatten von Elaria", "OWNER");
const NORDMARK = campaign("4a1c2d4e-5a6b-4c7d-8e9f-0a1b2c3d4e5f", "Nordmark", "PLAYER");

/** A session in the list's player or full view; `days` from now. */
function session(id: string, number: number, name: string, state: string, days: number, extra: object = {}) {
  const startsAt = new Date(Date.now() + days * 86_400_000).toISOString();
  return {
    view: "PLAYER",
    id,
    assetId: id,
    number,
    name,
    summary: null,
    state,
    startsAt,
    endsAt: null,
    mode: "IN_PERSON",
    place: "Taverne",
    participantIds: ["u1"],
    answers: [],
    ownResponse: null,
    played: null,
    ...extra,
  };
}

async function open(component: Component, url: string, permissions: string[] = ["campaigns.create"]) {
  const router = createRouter({ history: createMemoryHistory(), routes: buildRoutes([authModule, campaignsModule, questsModule, sessionsModule, chronicleModule, charactersModule, contentSharesModule]) });
  await router.push(url);
  for (const id of [ELARIA.id, NORDMARK.id]) {
    server.answers[`GET /api/v1/campaigns/${id}/sessions`] ??= { status: 200, body: { data: [] } };
  }
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  queryClient.setQueryData(["me", "profile"], { id: "u1", displayName: "Ada", effectiveGlobalPermissions: permissions });
  // In the app the page sits below its shells, so its own RouterView shows its child routes.
  const depth = router.currentRoute.value.matched.length;
  const { wrapper } = await mountWithApp(component, {
    router,
    global: { plugins: [[VueQueryPlugin, { queryClient }]], provide: { [viewDepthKey as symbol]: depth } },
  });
  await flushPromises();
  return { wrapper, router, queryClient };
}

afterEach(() => {
  server.answers = {};
  server.calls.length = 0;
  document.body.innerHTML = "";
});

describe("dashboard", () => {
  it("splits own and joined campaigns, filters and searches", async () => {
    server.answers["GET /api/v1/campaigns"] = { status: 200, body: { data: [ELARIA, NORDMARK], limit: 100, nextCursor: null, total: 2 } };
    server.answers["GET /api/v1/ruleset"] = { status: 200, body: { data: [RULESET], limit: 20, nextCursor: null, total: 1 } };
    const { wrapper } = await open(DashboardView, "/dashboard");

    expect(wrapper.find("#dashboard-owned").text()).toContain("(1)");
    expect(wrapper.find("#dashboard-joined").text()).toContain("(1)");
    expect(wrapper.text()).toContain("D&D 5e (2024)");
    const links = wrapper.findAll("a").map((a) => a.attributes("href"));
    expect(links).toContain(`/k/${toRefSegment(ELARIA.id, ELARIA.slug)}`);
    expect(links).toContain(`/k/${toRefSegment(NORDMARK.id, NORDMARK.slug)}/spiel`);

    await chooseOption(wrapper.find("#dashboard-filter").element, "joined");
    expect(wrapper.find("#dashboard-owned").exists()).toBe(false);
    await chooseOption(wrapper.find("#dashboard-filter").element, "all");
    server.answers["GET /api/v1/campaigns?search=zzz&limit=100"] = { status: 200, body: { data: [], limit: 100, nextCursor: null, total: 0 } };
    await wrapper.find("#dashboard-search").setValue("zzz");
    await vi.waitFor(() => expect(wrapper.text()).toContain("Keine Kampagne passt zu deiner Suche."));
  });

  it("shows cards with the number of members, or a list, and remembers the choice", async () => {
    // A storage of its own: the test environment may have none.
    const stored = new Map<string, string>();
    vi.stubGlobal("localStorage", {
      getItem: (key: string) => stored.get(key) ?? null,
      setItem: (key: string, value: string) => stored.set(key, value),
      removeItem: (key: string) => stored.delete(key),
    });
    server.answers["GET /api/v1/campaigns"] = {
      status: 200,
      body: { data: [{ ...ELARIA, memberCount: 4 }, { ...NORDMARK, memberCount: 1 }], limit: 100, nextCursor: null, total: 2 },
    };
    server.answers["GET /api/v1/ruleset"] = { status: 200, body: { data: [RULESET], limit: 20, nextCursor: null, total: 1 } };
    const { wrapper } = await open(DashboardView, "/dashboard");

    expect(wrapper.text()).toContain("4 Mitglieder");
    expect(wrapper.text()).toContain("1 Mitglied");
    expect(wrapper.find("table").exists()).toBe(false);

    await wrapper.find('button[aria-label="Listenansicht"]').trigger("click");
    expect(wrapper.findAll("table")).toHaveLength(2);
    expect(stored.get("questaria.dashboard.view")).toBe("list");
    wrapper.unmount();
    vi.unstubAllGlobals();
  });

  it("asks the server and finds campaigns by their game master, saying so", async () => {
    server.answers["GET /api/v1/campaigns"] = { status: 200, body: { data: [ELARIA, NORDMARK], limit: 100, nextCursor: null, total: 2 } };
    server.answers["GET /api/v1/campaigns?search=mira&limit=100"] = {
      status: 200,
      body: {
        data: [{ ...NORDMARK, searchMatch: { field: "member", member: { displayName: "Mira", userTag: "mira#000001", isOwner: true } } }],
        limit: 100,
        nextCursor: null,
        total: 1,
      },
    };
    server.answers["GET /api/v1/ruleset"] = { status: 200, body: { data: [RULESET], limit: 20, nextCursor: null, total: 1 } };
    const { wrapper } = await open(DashboardView, "/dashboard");

    await wrapper.find("#dashboard-search").setValue("mira");
    await vi.waitFor(() => expect(wrapper.text()).toContain("Gefunden über die Spielleitung Mira"));
    expect(wrapper.find("#dashboard-owned").exists()).toBe(false);
    expect(wrapper.find("#dashboard-joined").text()).toContain("(1)");
  });

  it("welcomes accounts without campaigns and offers creating only with the right", async () => {
    server.answers["GET /api/v1/campaigns"] = { status: 200, body: { data: [], limit: 100, nextCursor: null, total: 0 } };
    server.answers["GET /api/v1/ruleset"] = { status: 200, body: { data: [RULESET], limit: 20, nextCursor: null, total: 1 } };
    const allowed = await open(DashboardView, "/dashboard");
    expect(allowed.wrapper.text()).toContain("Willkommen bei Questaria");
    expect(allowed.wrapper.findAll("button").some((button) => button.text() === "Kampagne erstellen")).toBe(true);
    allowed.wrapper.unmount();

    const notAllowed = await open(DashboardView, "/dashboard", []);
    expect(notAllowed.wrapper.findAll("button").some((button) => button.text() === "Kampagne erstellen")).toBe(false);
  });

  it("creates a campaign and opens it", async () => {
    const created = campaign("5b1c2d4e-5a6b-4c7d-8e9f-0a1b2c3d4e5f", "Der Kupferkrug", "OWNER");
    server.answers["GET /api/v1/campaigns"] = { status: 200, body: { data: [], limit: 100, nextCursor: null, total: 0 } };
    server.answers["GET /api/v1/ruleset"] = { status: 200, body: { data: [RULESET], limit: 20, nextCursor: null, total: 1 } };
    server.answers["POST /api/v1/campaigns"] = { status: 201, body: created };
    const { wrapper, router } = await open(DashboardView, "/dashboard");

    await wrapper.findAll("button").find((button) => button.text() === "Kampagne erstellen")!.trigger("click");
    await flushPromises();
    const dialog = document.querySelector('[role="dialog"]')!;
    const name = dialog.querySelector<HTMLInputElement>('input[type="text"], input:not([type])')!;
    name.value = "  Der Kupferkrug ";
    name.dispatchEvent(new Event("input"));
    dialog.querySelector<HTMLFormElement>("form")!.dispatchEvent(new Event("submit"));
    await vi.waitFor(() => expect(router.currentRoute.value.path).toBe(`/k/${toRefSegment(created.id, created.slug)}`));

    // The only ruleset is chosen by itself.
    expect(server.calls.find((call) => call.method === "POST")?.body).toEqual({ name: "Der Kupferkrug", rulesetId: RULESET.id, officialContent: true });
  });
});

describe("campaign overview", () => {
  it("shows ruleset, role, the active members and the campaign's state", async () => {
    const segment = toRefSegment(ELARIA.id, ELARIA.slug);
    server.answers[`GET /api/v1/campaigns/${ELARIA.id}`] = { status: 200, body: ELARIA };
    server.answers["GET /api/v1/ruleset"] = { status: 200, body: { data: [RULESET], limit: 20, nextCursor: null, total: 1 } };
    server.answers[`GET /api/v1/campaigns/${ELARIA.id}/members`] = {
      status: 200,
      body: {
        data: [
          { id: "m1", userTag: "mara#000001", displayName: "Mara Lichtwacht", role: "PLAYER", status: "ACTIVE", joinedAt: null, version: 1 },
          { id: "m2", userTag: "rovan#000002", displayName: "Rovan", role: "PLAYER", status: "REVOKED", joinedAt: null, version: 1 },
        ],
      },
    };
    server.answers[`GET /api/v1/campaigns/${ELARIA.id}/quests`] = {
      status: 200,
      body: {
        data: [
          quest("5f1c2d4e-5a6b-4c7d-8e9f-0a1b2c3d4e51", "Das Siegel des Nordtors", "ACCEPTED", { done: 2, total: 4 }),
          quest("5f1c2d4e-5a6b-4c7d-8e9f-0a1b2c3d4e52", "Kräuter für Mara", "OFFERED", { done: 0, total: 0 }),
          quest("5f1c2d4e-5a6b-4c7d-8e9f-0a1b2c3d4e53", "Das verlorene Buch", "COMPLETED", { done: 3, total: 3 }),
        ],
      },
    };
    server.answers[`GET /api/v1/campaigns/${ELARIA.id}/sessions`] = {
      status: 200,
      body: { data: [session("6a1c2d4e-5a6b-4c7d-8e9f-0a1b2c3d4e61", 3, "Der Weg nach Norden", "INVITED", 2)] },
    };
    const { wrapper } = await open(CampaignOverviewView, `/k/${segment}`);

    expect(wrapper.find("h1").text()).toBe("Die Schatten von Elaria");
    // The next session with the participants' answers.
    await vi.waitFor(() => expect(wrapper.text()).toContain("Der Weg nach Norden"));
    expect(wrapper.text()).toContain("Session 3");
    // Running quests: accepted before offered, finished ones left out.
    await vi.waitFor(() => expect(wrapper.text()).toContain("Kräuter für Mara"));
    const running = wrapper.findAll("a.name-link").map((link) => link.text());
    expect(running).toEqual(["Das Siegel des Nordtors", "Kräuter für Mara"]);
    expect(wrapper.text()).toContain("2 von 4");
    expect(wrapper.text()).toContain("Kampagne · D&D 5e (2024)");
    expect(wrapper.text()).toContain("Spielleitung");
    expect(wrapper.text()).toContain("Mara Lichtwacht");
    expect(wrapper.text()).not.toContain("Rovan");
    expect(wrapper.text()).toContain("12");
    // Without the right to invite there is no button.
    expect(wrapper.text()).not.toContain("Spieler einladen");
  });

  it("lets the game master change name and description right on the overview", async () => {
    const segment = toRefSegment(ELARIA.id, ELARIA.slug);
    server.answers[`GET /api/v1/campaigns/${ELARIA.id}`] = {
      status: 200,
      body: { ...ELARIA, effectivePermissions: ["campaigns.update"] },
    };
    server.answers["GET /api/v1/ruleset"] = { status: 200, body: { data: [RULESET], limit: 20, nextCursor: null, total: 1 } };
    server.answers[`GET /api/v1/campaigns/${ELARIA.id}/members`] = { status: 200, body: { data: [] } };
    server.answers[`PATCH /api/v1/campaigns/${ELARIA.id}`] = { status: 200, body: { ...ELARIA, name: "Elaria", merged: [] } };
    const { wrapper } = await open(CampaignOverviewView, `/k/${segment}`);

    const editables = wrapper.findAll("button[aria-label]").map((button) => button.attributes("aria-label"));
    expect(editables).toEqual(expect.arrayContaining(["Name ändern", "Spielstand ändern", "Worum es geht bearbeiten"]));

    // The description changes in place, in the rich text editor.
    await wrapper.find('button[aria-label="Worum es geht bearbeiten"]').trigger("click");
    expect(wrapper.find('[role="toolbar"]').exists()).toBe(true);
    expect(wrapper.find('button[aria-label="Worum es geht bearbeiten"]').exists()).toBe(false);
  });

  it("keeps the overview read-only without the right to change the campaign", async () => {
    const segment = toRefSegment(ELARIA.id, ELARIA.slug);
    server.answers[`GET /api/v1/campaigns/${ELARIA.id}`] = { status: 200, body: ELARIA };
    server.answers["GET /api/v1/ruleset"] = { status: 200, body: { data: [RULESET], limit: 20, nextCursor: null, total: 1 } };
    server.answers[`GET /api/v1/campaigns/${ELARIA.id}/members`] = { status: 200, body: { data: [] } };
    const { wrapper } = await open(CampaignOverviewView, `/k/${segment}`);

    expect(wrapper.find('button[aria-label="Name ändern"]').exists()).toBe(false);
  });

  it("lets the game master invite right from the party card", async () => {
    const segment = toRefSegment(ELARIA.id, ELARIA.slug);
    server.answers[`GET /api/v1/campaigns/${ELARIA.id}`] = {
      status: 200,
      body: { ...ELARIA, effectivePermissions: ["campaignInvitations.create"] },
    };
    server.answers["GET /api/v1/ruleset"] = { status: 200, body: { data: [RULESET], limit: 20, nextCursor: null, total: 1 } };
    server.answers[`GET /api/v1/campaigns/${ELARIA.id}/members`] = { status: 200, body: { data: [] } };
    const { wrapper } = await open(CampaignOverviewView, `/k/${segment}`);

    const invite = wrapper.findAll("a").find((link) => link.text() === "Spieler einladen");
    expect(invite?.attributes("href")).toBe(`/k/${segment}/einladen`);
  });
});

describe("player overview", () => {
  it("shows the planned sessions to answer, the played ones, own characters, discoveries and the group", async () => {
    const segment = toRefSegment(NORDMARK.id, NORDMARK.slug);
    server.answers[`GET /api/v1/campaigns/${NORDMARK.id}`] = { status: 200, body: NORDMARK };
    server.answers["GET /api/v1/ruleset"] = { status: 200, body: { data: [RULESET], limit: 20, nextCursor: null, total: 1 } };
    server.answers[`GET /api/v1/campaigns/${NORDMARK.id}/sessions`] = {
      status: 200,
      body: {
        data: [
          session("6a1c2d4e-5a6b-4c7d-8e9f-0a1b2c3d4e71", 5, "Das Tor im Eis", "INVITED", 3),
          session("6a1c2d4e-5a6b-4c7d-8e9f-0a1b2c3d4e72", 4, "Ankunft in Nordmark", "PLAYED", -4, {
            played: { minutes: 200, attendeeIds: ["u1"], recapHtml: "<p>Die Gruppe erreichte die Mauer.</p>" },
          }),
        ],
      },
    };
    server.answers[`GET /api/v1/campaigns/${NORDMARK.id}/quests`] = { status: 200, body: { data: [] } };
    server.answers[`GET /api/v1/campaigns/${NORDMARK.id}/members`] = {
      status: 200,
      body: {
        data: [
          { id: "m0", userId: "u9", displayName: "Sera", role: "EDITOR", isOwner: true },
          { id: "m1", userId: "u1", displayName: "Ada", role: "PLAYER", isOwner: false },
        ],
      },
    };
    server.answers[`GET /api/v1/campaigns/${NORDMARK.id}/characters`] = {
      status: 200,
      body: {
        data: [
          {
            view: "FULL",
            id: "7a1c2d4e-5a6b-4c7d-8e9f-0a1b2c3d4e81",
            assetId: "7a1c2d4e-5a6b-4c7d-8e9f-0a1b2c3d4e82",
            name: "Brannoc",
            status: "ACTIVE",
            playerId: "u1",
            level: 3,
            species: { assetId: "s", name: "Zwerg" },
            classes: [{ class: { assetId: "c", name: "Kämpfer" }, subclass: null, level: 3 }],
          },
        ],
      },
    };
    server.answers[`GET /api/v1/campaigns/${NORDMARK.id}/shares`] = {
      status: 200,
      body: {
        data: [
          {
            view: "PLAYER",
            id: "8a1c2d4e-5a6b-4c7d-8e9f-0a1b2c3d4e91",
            assetId: "8a1c2d4e-5a6b-4c7d-8e9f-0a1b2c3d4e92",
            expiresAt: null,
            revealedAt: new Date(Date.now() - 3_600_000).toISOString(),
            asset: { id: "8a1c2d4e-5a6b-4c7d-8e9f-0a1b2c3d4e92", assetType: "LOCATION", title: "Die Eismauer" },
          },
        ],
        pageInfo: { nextCursor: null },
      },
    };
    const { wrapper } = await open(PlayerOverviewView, `/k/${segment}/spiel`);

    expect(wrapper.find("h1").text()).toBe(NORDMARK.name);
    // The banner names the game master, the sessions played and the party's characters.
    await vi.waitFor(() => expect(wrapper.text()).toContain("Spielleitung Sera · 1 Session gespielt · 1 Charakter"));
    expect(wrapper.find('a[href$="/spiel/charakter"]').text()).toContain("Mein Charakter");
    await vi.waitFor(() => expect(wrapper.text()).toContain("Das Tor im Eis"));
    expect(wrapper.text()).toContain("Geplante Sessions");
    // Invited and not answered yet: the answer buttons stand right there.
    expect(wrapper.text()).toContain("Bin dabei");
    expect(wrapper.text()).toContain("Ankunft in Nordmark");
    // The newest played session stands open with its recap.
    expect(wrapper.text()).toContain("Vergangene Sessions");
    expect(wrapper.text()).toContain("Die Gruppe erreichte die Mauer.");
    await vi.waitFor(() => expect(wrapper.text()).toContain("Brannoc"));
    expect(wrapper.text()).toContain("Zwerg · Kämpfer 3");
    await vi.waitFor(() => expect(wrapper.text()).toContain("Die Eismauer"));
    // A tile per kind leads to its tab of the discoveries; the rows name the kind in the singular.
    const tile = wrapper.find('a[href$="/spiel/entdeckungen?art=orte"]');
    expect(tile.text()).toMatch(/orte\s*1/i);
    expect(wrapper.text()).toContain("Ort");
    // The game master first, then the others with their characters.
    expect(wrapper.text()).toContain("Spielleitung");
    expect(wrapper.text()).toMatch(/Ada\s*\(du\)/);
  });
});
