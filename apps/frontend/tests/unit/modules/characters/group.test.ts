import { flushPromises } from "@vue/test-utils";
import { afterEach, describe, expect, it, vi } from "vitest";

// The API client keeps the fetch it finds when it is created, so the fake server comes first.
const server = vi.hoisted(() => {
  const state = { answers: {} as Record<string, { status: number; body?: unknown }> };
  globalThis.fetch = (async (request: Request) => {
    const url = new URL(request.url);
    const answer = state.answers[`${request.method} ${url.pathname}`] ?? { status: 404, body: { error: { code: "NOT_FOUND", message: "-" } } };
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
import { SEARCH_CONTENT_KINDS, searchContentKindsOf } from "@/core/search/entries";
import { authModule } from "@/modules/auth";
import { campaignsModule } from "@/modules/campaigns";
import { charactersModule } from "@/modules/characters";
import { rememberCharacter } from "@/modules/characters/myCharacter";
import CharacterContent from "@/modules/characters/components/CharacterContent.vue";
import GroupView from "@/modules/characters/views/GroupView.vue";
import MyCharacterView from "@/modules/characters/views/MyCharacterView.vue";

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
  effectivePermissions: ["characters.read", "characters.create"],
  readOnly: null,
};
const SEGMENT = toRefSegment(CAMPAIGN.id, CAMPAIGN.slug);
const ELOWEN = "7a1c2d4e-5a6b-4c7d-8e9f-0a1b2c3d4e01";
const LYRA = "7a1c2d4e-5a6b-4c7d-8e9f-0a1b2c3d4e02";

const base = { summary: null, species: null, background: null, updatedAt: "2026-12-01T10:00:00Z" };
const own = (id: string, name: string) => ({
  ...base,
  view: "FULL",
  id,
  assetId: `${id.slice(0, -1)}a`,
  name,
  playerId: "u1",
  status: "ACTIVE",
  version: 1,
  assetVersion: 1,
  classes: [{ class: { assetId: "c1", name: "Magier" }, subclass: null, level: 2 }],
  level: 2,
});
const other = (id: string, name: string, playerId: string | null) => ({
  ...base,
  view: "GROUP",
  id,
  assetId: `${id.slice(0, -1)}a`,
  name,
  playerId,
  classes: [{ class: { assetId: "c2", name: "Barbar" }, subclass: null, level: 3 }],
  level: 3,
});

async function open(url: string, view: Component, characters: unknown[], props: Record<string, unknown> = {}) {
  server.answers[`GET /api/v1/campaigns/${CAMPAIGN.id}`] = { status: 200, body: CAMPAIGN };
  server.answers[`GET /api/v1/campaigns/${CAMPAIGN.id}/members`] = {
    status: 200,
    body: {
      data: [
        { userId: "u9", displayName: "Greta", role: "EDITOR", isOwner: true },
        { userId: "u1", displayName: "Ada", role: "PLAYER", isOwner: false },
        { userId: "u2", displayName: "Bodo", role: "PLAYER", isOwner: false },
      ],
    },
  };
  server.answers[`GET /api/v1/campaigns/${CAMPAIGN.id}/characters`] = { status: 200, body: { data: characters } };
  server.answers[`GET /api/v1/campaigns/${CAMPAIGN.id}/assets/covers`] = { status: 200, body: { data: [] } };
  const modules = [authModule, campaignsModule, charactersModule];
  const router = createRouter({ history: createMemoryHistory(), routes: buildRoutes(modules) });
  await router.push(url);
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  queryClient.setQueryData(["me", "profile"], { id: "u1", displayName: "Ada", effectiveGlobalPermissions: [] });
  const { wrapper } = await mountWithApp(view, {
    router,
    props,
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
  localStorage.clear();
  document.body.innerHTML = "";
});

describe("the group of the player view", () => {
  it("lists the players with their characters and leaves prepared ones out", async () => {
    const { wrapper } = await open(`/k/${SEGMENT}/spiel/charaktere`, GroupView, [
      own(ELOWEN, "Elowen"),
      other("7a1c2d4e-5a6b-4c7d-8e9f-0a1b2c3d4e03", "Brom", "u2"),
      other("7a1c2d4e-5a6b-4c7d-8e9f-0a1b2c3d4e04", "Mira", null),
    ]);

    await vi.waitFor(() => expect(wrapper.text()).toContain("Elowen"));
    expect(wrapper.text()).toContain("2 Spieler");
    expect(wrapper.text()).toContain("2 Charaktere");
    expect(wrapper.text()).not.toContain("Mira");
    // The own character opens its sheet, a fellow player's its short view.
    const table = wrapper.find("table");
    expect(table.find("a").text()).toBe("Elowen");
    expect(table.find("button").text()).toBe("Brom");
    // The signed-in player first; the game master beside the table.
    const rows = table.findAll("tbody tr").map((row) => row.text());
    expect(rows[0]).toContain("Ada");
    expect(rows[1]).toContain("Bodo");
    expect(table.text()).not.toContain("Greta");
    expect(wrapper.text()).toContain("Greta");
  });
});

describe("my character", () => {
  it("opens the own character last opened", async () => {
    rememberCharacter(CAMPAIGN.id, LYRA);
    const { router } = await open(`/k/${SEGMENT}/spiel/charakter`, MyCharacterView, [own(ELOWEN, "Elowen"), own(LYRA, "Lyra")]);

    // The sheet is loaded lazily; under a busy test run that takes a while.
    await vi.waitFor(() => expect(router.currentRoute.value.name).toBe("player-character"), { timeout: 5000 });
    expect(router.currentRoute.value.params.character).toBe(toRefSegment(LYRA));
  });

  it("says so without an own character", async () => {
    const { wrapper, router } = await open(`/k/${SEGMENT}/spiel/charakter`, MyCharacterView, [other(ELOWEN, "Brom", "u2")]);

    await vi.waitFor(() => expect(wrapper.text()).toContain("Noch kein Charakter"));
    expect(router.currentRoute.value.name).toBe("player-my-character");
    expect(wrapper.text()).toContain("Charakter erstellen");
  });
});

describe("a character's short view", () => {
  it("names player and classes, without the way to a sheet others can't open", async () => {
    const brom = "7a1c2d4e-5a6b-4c7d-8e9f-0a1b2c3d4e03";
    const { wrapper } = await open(`/k/${SEGMENT}/spiel/charaktere`, CharacterContent, [other(brom, "Brom", "u2")], {
      campaignId: CAMPAIGN.id,
      characterId: brom,
    });

    await vi.waitFor(() => expect(wrapper.text()).toContain("Bodo"));
    expect(wrapper.text()).toContain("Barbar 3");
    expect(wrapper.text()).not.toContain("Charakterbogen öffnen");
  });
});
