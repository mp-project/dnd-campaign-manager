import { flushPromises } from "@vue/test-utils";
import { afterEach, describe, expect, it, vi } from "vitest";

// The API client keeps the fetch it finds when it is created, so the fake server comes first.
const server = vi.hoisted(() => {
  const state = {
    answers: {} as Record<string, { status: number; body?: unknown }>,
    calls: [] as string[],
  };
  globalThis.fetch = (async (request: Request) => {
    const url = new URL(request.url);
    state.calls.push(`${request.method} ${url.pathname}${url.search}`);
    const answer = state.answers[`${request.method} ${url.pathname}${url.search}`] ??
      state.answers[`${request.method} ${url.pathname}`] ?? { status: 404, body: { error: { code: "NOT_FOUND", message: "-" } } };
    return new Response(answer.body === undefined ? null : JSON.stringify(answer.body), {
      status: answer.status,
      headers: { "content-type": "application/json" },
    });
  }) as typeof fetch;
  return state;
});

import { QueryClient, VueQueryPlugin } from "@tanstack/vue-query";
import { createPinia } from "pinia";
import { createMemoryHistory, createRouter } from "vue-router";

import { frontendModules } from "@/app/modules";
import { buildRoutes } from "@/app/router";
import { meKey } from "@/core/api/queryClient";
import SearchPalette from "@/modules/search/components/SearchPalette.vue";

import { mountWithApp } from "../../helpers/mount";

const CAMPAIGN = {
  id: "3f1c2d4e-5a6b-4c7d-8e9f-0a1b2c3d4e5f",
  slug: "elaria",
  name: "Die Schatten von Elaria",
  role: "PLAYER",
  status: "ACTIVE",
  archivedAt: null,
  effectivePermissions: [],
  searchMatch: { field: "member", member: { displayName: "Mira Falkenstein", userTag: "mira#000001", isOwner: true } },
};

async function open(url = "/dashboard") {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  queryClient.setQueryData(meKey("profile"), { id: "u1", displayName: "Jonas", effectiveGlobalPermissions: ["campaigns.create"] });
  queryClient.setQueryData(meKey("campaigns"), { data: [CAMPAIGN], pageInfo: { limit: 100, nextCursor: null } });
  const router = createRouter({ history: createMemoryHistory(), routes: buildRoutes(frontendModules) });
  await router.push(url);
  const { wrapper } = await mountWithApp(SearchPalette, {
    router,
    global: { plugins: [[VueQueryPlugin, { queryClient }], createPinia()] },
  });
  await flushPromises();
  return { wrapper, router };
}

const input = () => document.body.querySelector<HTMLInputElement>("#search-palette-input");
const options = () =>
  [...document.body.querySelectorAll<HTMLElement>("[role=option]")].map((option) =>
    [...option.querySelectorAll("span span")].map((part) => part.textContent?.trim()).join(" | "),
  );
async function type(value: string) {
  const field = input()!;
  field.value = value;
  field.dispatchEvent(new Event("input"));
  await flushPromises();
}

afterEach(() => {
  server.calls.length = 0;
  server.answers = {};
  document.body.replaceChildren();
});

describe("general search", () => {
  it("opens with Ctrl+K and finds pages and actions by their words, without asking the server", async () => {
    await open();
    expect(input()).toBeNull();

    document.dispatchEvent(new KeyboardEvent("keydown", { key: "k", ctrlKey: true }));
    await flushPromises();
    expect(input()).not.toBeNull();

    await type("passwort");
    expect(options()).toEqual(["Konto: Anmeldung & Sicherheit"]);
    await type("kampagne erst");
    expect(options()).toEqual(["Kampagne erstellen | Aktion"]);
    expect(server.calls).toEqual([]);
  });

  it("leaves the shortcuts alone while another dialog is open", async () => {
    await open();
    const other = document.createElement("div");
    other.setAttribute("aria-modal", "true");
    document.body.append(other);

    document.dispatchEvent(new KeyboardEvent("keydown", { key: "k", ctrlKey: true }));
    document.dispatchEvent(new KeyboardEvent("keydown", { key: "/" }));
    await flushPromises();
    expect(input()).toBeNull();
  });

  it("finds campaigns by their members and the people of shared campaigns, and opens one", async () => {
    server.answers["GET /api/v1/search?q=mira"] = {
      status: 200,
      body: {
        campaigns: [CAMPAIGN],
        people: [
          {
            userId: "u2",
            displayName: "Mira Falkenstein",
            userTag: "mira#000001",
            campaigns: [{ id: CAMPAIGN.id, name: CAMPAIGN.name, slug: CAMPAIGN.slug, role: "OWNER" }],
          },
        ],
      },
    };
    const { router } = await open();
    document.dispatchEvent(new KeyboardEvent("keydown", { key: "/" }));
    await flushPromises();

    await type("mira");
    await vi.waitFor(() =>
      expect(options()).toEqual([
        "Die Schatten von Elaria | Gefunden über die Spielleitung Mira Falkenstein",
        "Mira Falkenstein | mira#000001 · Die Schatten von Elaria (Spielleitung)",
      ]),
    );

    // The person opens the shared campaign, here in the player view (the viewer plays there).
    input()!.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowDown", bubbles: true }));
    input()!.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true }));
    await vi.waitFor(() => expect(router.currentRoute.value.path).toMatch(/^\/k\/.+-elaria\/spiel$/));
    expect(input()).toBeNull();
  });
});
