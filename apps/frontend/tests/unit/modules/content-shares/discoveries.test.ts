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
import { createMemoryHistory, createRouter, viewDepthKey } from "vue-router";

import { buildRoutes } from "@/app/router";
import { SEARCH_CONTENT_KINDS, searchContentKindsOf } from "@/core/search/entries";
import { authModule } from "@/modules/auth";
import { campaignsModule } from "@/modules/campaigns";
import { contentSharesModule } from "@/modules/content-shares";
import DiscoveriesView from "@/modules/content-shares/views/DiscoveriesView.vue";
import { locationsModule } from "@/modules/locations";
import { npcsModule } from "@/modules/npcs";

import { mountWithApp } from "../../helpers/mount";

const CAMPAIGN = {
  id: "4a1c2d4e-5a6b-4c7d-8e9f-0a1b2c3d4e5f",
  version: 1,
  createdAt: "2026-11-01T10:00:00Z",
  updatedAt: "2026-11-01T10:00:00Z",
  deletedAt: null,
  createdBy: "u9",
  updatedBy: null,
  ownerUserId: "u9",
  rulesetId: "11111111-1111-4111-8111-111111111111",
  name: "Nordmark",
  slug: "nordmark",
  description: null,
  descriptionHtml: null,
  status: "ACTIVE",
  currentGameDay: 1,
  longRestCount: 0,
  archivedAt: null,
  isOwner: false,
  role: "PLAYER",
  effectivePermissions: ["contentShares.read"],
  readOnly: null,
};
const SEGMENT = toRefSegment(CAMPAIGN.id, CAMPAIGN.slug);

function share(id: string, assetType: string, title: string, revealedAt: string) {
  const assetId = `${id.slice(0, -1)}a`;
  return { view: "PLAYER", id, assetId, expiresAt: null, revealedAt, asset: { id: assetId, assetType, title } };
}

async function open(url: string) {
  server.answers[`GET /api/v1/campaigns/${CAMPAIGN.id}`] = { status: 200, body: CAMPAIGN };
  server.answers[`GET /api/v1/campaigns/${CAMPAIGN.id}/sessions`] = {
    status: 200,
    body: {
      data: [
        { view: "PLAYER", id: "s4", assetId: "s4", number: 4, name: "Am Tor", summary: null, state: "PLAYED", startsAt: "2026-12-05T18:00:00Z", endsAt: "2026-12-05T22:00:00Z", mode: "ONLINE", place: null, participantIds: ["u1"], answers: [], ownResponse: null, played: null },
      ],
    },
  };
  server.answers[`GET /api/v1/campaigns/${CAMPAIGN.id}/shares`] = {
    status: 200,
    body: {
      data: [
        share("8a1c2d4e-5a6b-4c7d-8e9f-0a1b2c3d4e91", "NPC", "Hauptmann Rovan", "2026-12-05T20:30:00Z"),
        share("8a1c2d4e-5a6b-4c7d-8e9f-0a1b2c3d4e81", "LOCATION", "Die Eismauer", "2026-12-01T12:00:00Z"),
      ],
      pageInfo: { nextCursor: null },
    },
  };
  const modules = [authModule, campaignsModule, contentSharesModule, locationsModule, npcsModule];
  const router = createRouter({ history: createMemoryHistory(), routes: buildRoutes(modules) });
  await router.push(url);
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  queryClient.setQueryData(["me", "profile"], { id: "u1", displayName: "Ada", effectiveGlobalPermissions: [] });
  const { wrapper } = await mountWithApp(DiscoveriesView, {
    router,
    global: {
      plugins: [[VueQueryPlugin, { queryClient }]],
      provide: { [viewDepthKey as symbol]: router.currentRoute.value.matched.length, [SEARCH_CONTENT_KINDS as symbol]: searchContentKindsOf(modules) },
    },
  });
  await flushPromises();
  return { wrapper, router };
}

afterEach(() => {
  server.answers = {};
  server.calls.length = 0;
  document.body.innerHTML = "";
});

describe("discoveries", () => {
  it("lists what was revealed, newest first, with the session it happened in", async () => {
    const { wrapper } = await open(`/k/${SEGMENT}/spiel/entdeckungen`);

    await vi.waitFor(() => expect(wrapper.text()).toContain("Hauptmann Rovan"));
    expect(wrapper.text()).toContain("2 Entdeckungen");
    expect(wrapper.text()).toContain("Alle · 2");
    expect(wrapper.text()).toContain("Orte · 1");
    const rows = wrapper.findAll("tbody tr").map((row) => row.text());
    expect(rows[0]).toContain("Hauptmann Rovan");
    expect(rows[0]).toContain("Person");
    // Revealed during the evening of session 4; the place before any session.
    expect(rows[0]).toContain("Session 4");
    expect(rows[1]).toContain("Die Eismauer");
    expect(rows[1]).toContain("Zwischen den Sessions");
  });

  it("filters by kind from the address and by name", async () => {
    const { wrapper } = await open(`/k/${SEGMENT}/spiel/entdeckungen?art=orte`);

    await vi.waitFor(() => expect(wrapper.text()).toContain("Die Eismauer"));
    expect(wrapper.text()).not.toContain("Hauptmann Rovan");
    expect(wrapper.text()).toContain("1 Entdeckung");

    await wrapper.find("input[type='search']").setValue("rovan");
    await flushPromises();
    expect(wrapper.text()).toContain("Keine Entdeckung passt zur Suche.");
  });
});
