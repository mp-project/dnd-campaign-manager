import { flushPromises } from "@vue/test-utils";
import { afterEach, describe, expect, it, vi } from "vitest";

// The API client keeps the fetch it finds when it is created, so the fake server comes first.
const server = vi.hoisted(() => {
  const state = {
    answers: {} as Record<string, { status: number; body?: unknown }>,
    calls: [] as Array<{ method: string; path: string; search: string }>,
  };
  globalThis.fetch = (async (request: Request) => {
    const url = new URL(request.url);
    state.calls.push({ method: request.method, path: url.pathname, search: url.search });
    const answer = state.answers[`${request.method} ${url.pathname}`] ?? { status: 404, body: { error: { code: "NOT_FOUND", message: "-" } } };
    return new Response(JSON.stringify(answer.body), { status: answer.status, headers: { "content-type": "application/json" } });
  }) as typeof fetch;
  return state;
});

import { toRefSegment } from "@dnd/contracts";
import { QueryClient, VueQueryPlugin } from "@tanstack/vue-query";
import { createMemoryHistory, createRouter, viewDepthKey } from "vue-router";

import { buildRoutes } from "@/app/router";
import { authModule } from "@/modules/auth";
import { campaignsModule } from "@/modules/campaigns";
import { itemsModule } from "@/modules/items";
import ItemsView from "@/modules/items/views/ItemsView.vue";

import { mountWithApp } from "../../helpers/mount";

const CAMPAIGN_ID = "4a1c2d4e-5a6b-4c7d-8e9f-0a1b2c3d4e5f";
const ITEM_ID = "5a1c2d4e-5a6b-4c7d-8e9f-0a1b2c3d4e5f";

function campaign(role: "EDITOR" | "PLAYER") {
  return {
    id: CAMPAIGN_ID,
    version: 1,
    ownerUserId: "u9",
    rulesetId: "11111111-1111-4111-8111-111111111111",
    name: "Nordmark",
    slug: "nordmark",
    status: "ACTIVE",
    archivedAt: null,
    isOwner: role === "EDITOR",
    role,
    effectivePermissions: role === "EDITOR" ? ["items.create", "items.update", "items.delete", "items.fork", "items.restore"] : [],
    readOnly: null,
  };
}

function item(view: "FULL" | "PLAYER") {
  return {
    view,
    id: ITEM_ID,
    assetId: ITEM_ID,
    scope: "CAMPAIGN",
    name: "Langschwert",
    summary: null,
    code: "longsword",
    category: "WEAPON",
    rarity: null,
    attunementMode: "NONE",
    costAmount: 15,
    costCurrency: "GP",
    ...(view === "FULL" ? { status: "ACTIVE", releasedToPlayers: false, version: 1, assetVersion: 1 } : {}),
  };
}

async function open(role: "EDITOR" | "PLAYER") {
  const player = role === "PLAYER";
  server.answers[`GET /api/v1/campaigns/${CAMPAIGN_ID}`] = { status: 200, body: campaign(role) };
  server.answers[`GET /api/v1/campaigns/${CAMPAIGN_ID}/catalog/items`] = {
    status: 200,
    body: { data: [item(player ? "PLAYER" : "FULL")], pageInfo: { nextCursor: null } },
  };
  const modules = [authModule, campaignsModule, itemsModule];
  const router = createRouter({ history: createMemoryHistory(), routes: buildRoutes(modules) });
  const segment = toRefSegment(CAMPAIGN_ID, "nordmark");
  await router.push(player ? `/k/${segment}/spiel/kompendium/gegenstaende` : `/k/${segment}/kompendium/gegenstaende`);
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  queryClient.setQueryData(["me", "profile"], { id: "u1", displayName: "Ada", effectiveGlobalPermissions: [] });
  const { wrapper } = await mountWithApp(ItemsView, {
    router,
    global: {
      plugins: [[VueQueryPlugin, { queryClient }]],
      provide: { [viewDepthKey as symbol]: router.currentRoute.value.matched.length },
    },
  });
  await vi.waitFor(async () => {
    await flushPromises();
    expect(wrapper.text()).toContain("Langschwert");
  });
  return wrapper;
}

afterEach(() => {
  server.answers = {};
  server.calls.length = 0;
  document.body.innerHTML = "";
});

describe("ItemsView", () => {
  it("shows game masters who sees each item, without a source", async () => {
    const wrapper = await open("EDITOR");
    const headers = wrapper.findAll("thead th").map((cell) => cell.text());

    expect(headers).toContain("Sichtbarkeit");
    expect(headers).not.toContain("Quelle");
    expect(wrapper.text()).toContain("Status");
    expect(wrapper.text()).not.toContain("Eigener Inhalt");
    expect(wrapper.text()).not.toContain("Regelwerk");
    expect(server.calls.filter((call) => call.path.endsWith("/catalog/items")).every((call) => !call.search.includes("scope"))).toBe(true);
  });

  it("leaves the visibility column and the status filter out of the player view", async () => {
    const wrapper = await open("PLAYER");
    const headers = wrapper.findAll("thead th").map((cell) => cell.text());

    expect(headers).not.toContain("Sichtbarkeit");
    expect(wrapper.text()).not.toContain("Status");
    expect(wrapper.text()).not.toContain("Eigener Inhalt");
  });
});
