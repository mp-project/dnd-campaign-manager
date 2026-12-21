import { flushPromises } from "@vue/test-utils";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { defineComponent, h } from "vue";

const CAMPAIGN = "4a1c2d4e-5a6b-4c7d-8e9f-0a1b2c3d4e5f";

const server = vi.hoisted(() => {
  const state = { languages: ["de", "en"], asked: [] as (string | null)[] };
  globalThis.fetch = (async (input: Request) => {
    const asked = input.headers.get("x-content-language");
    state.asked.push(asked);
    return new Response(JSON.stringify({ languages: state.languages, shown: asked ?? "de" }), {
      status: 200,
      headers: { "content-type": "application/json" },
    });
  }) as unknown as typeof fetch;
  return state;
});

import { QueryClient, VueQueryPlugin } from "@tanstack/vue-query";

import { api, originalApi } from "@/core/api/client";
import { useContentLanguage } from "@/modules/campaign-settings/contentLanguage";

import { mountWithApp } from "../../helpers/mount";

async function languageOf(campaign: string, languages = ["de", "en"]) {
  Object.assign(server, { languages, asked: [] });
  let shown!: ReturnType<typeof useContentLanguage>;
  await mountWithApp(
    defineComponent(() => {
      shown = useContentLanguage(campaign);
      return () => h("div");
    }),
    { global: { plugins: [[VueQueryPlugin, { queryClient: new QueryClient({ defaultOptions: { queries: { retry: false } } }) }]] } },
  );
  await flushPromises();
  return shown;
}

describe("language content is shown in", () => {
  beforeEach(() => localStorage.clear());

  it("is the campaign's until the person chooses, then theirs for every request of the campaign", async () => {
    const shown = await languageOf(CAMPAIGN);

    expect(shown.shown.value).toBe("de");
    expect(server.asked).toEqual([null]);

    await shown.choose("en");
    await flushPromises();
    expect(shown.shown.value).toBe("en");
    expect(server.asked).toEqual([null, "en"]);
    expect((await languageOf("5a1c2d4e-5a6b-4c7d-8e9f-0a1b2c3d4e5f")).shown.value).toBe("de");
  });

  it("can only be switched where there is content in several languages", async () => {
    expect((await languageOf("6a1c2d4e-5a6b-4c7d-8e9f-0a1b2c3d4e5f")).switchable.value).toBe(true);
    expect((await languageOf("6a1c2d4e-5a6b-4c7d-8e9f-0a1b2c3d4e5f", ["en"])).switchable.value).toBe(false);
  });

  it("never reaches what editors load: they ask for the original", async () => {
    const campaignId = "7a1c2d4e-5a6b-4c7d-8e9f-0a1b2c3d4e5f";

    await (await languageOf(campaignId)).choose("en");
    server.asked = [];
    await api.GET("/api/v1/campaigns/{campaignId}/npcs", { params: { path: { campaignId } } });
    await originalApi.GET("/api/v1/campaigns/{campaignId}/npcs", { params: { path: { campaignId } } });
    await api.GET("/api/v1/me");
    expect(server.asked).toEqual(["en", "original", null]);
  });
});
