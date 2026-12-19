import { flushPromises } from "@vue/test-utils";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { defineComponent, h } from "vue";

const ACCOUNT = "9a1c2d4e-5a6b-4c7d-8e9f-0a1b2c3d4e5f";
const CAMPAIGN = "4a1c2d4e-5a6b-4c7d-8e9f-0a1b2c3d4e5f";

const server = vi.hoisted(() => {
  const state = { language: null as string | null, languages: ["de", "en"], status: 200 };
  globalThis.fetch = (async (input: Request | string) => {
    const url = typeof input === "string" ? input : input.url;
    const body = url.includes("content-languages")
      ? { languages: state.languages }
      : { contentFilter: { language: state.language }, error: { code: "NOT_FOUND", message: "-" } };
    return new Response(JSON.stringify(body), { status: state.status, headers: { "content-type": "application/json" } });
  }) as unknown as typeof fetch;
  return state;
});
vi.mock("@/core/auth/session", async (original) => ({
  ...(await original<object>()),
  useMe: () => ({ data: { value: { id: "9a1c2d4e-5a6b-4c7d-8e9f-0a1b2c3d4e5f" } } }),
}));

import { QueryClient, VueQueryPlugin } from "@tanstack/vue-query";

import { useContentLanguage, useLanguageFilter } from "@/modules/campaign-settings/contentLanguage";

import { mountWithApp } from "../../helpers/mount";

async function filterOf(options: { language: string | null; languages?: string[]; status?: number; campaign?: string }) {
  Object.assign(server, { languages: ["de", "en"], status: 200, ...options });
  let wasReady = true;
  let filter!: ReturnType<typeof useLanguageFilter>;
  let shown!: ReturnType<typeof useContentLanguage>;
  await mountWithApp(
    defineComponent(() => {
      filter = useLanguageFilter(options.campaign ?? CAMPAIGN);
      shown = useContentLanguage(options.campaign ?? CAMPAIGN);
      wasReady = filter.ready.value;
      return () => h("div");
    }),
    { global: { plugins: [[VueQueryPlugin, { queryClient: new QueryClient({ defaultOptions: { queries: { retry: false } } }) }]] } },
  );
  await flushPromises();
  return { filter, shown, readyAtStart: wasReady };
}

describe("language of content lists", () => {
  beforeEach(() => localStorage.clear());

  it("waits for the campaign's language and starts with it", async () => {
    const { filter, shown, readyAtStart } = await filterOf({ language: "de" });

    expect(readyAtStart).toBe(false);
    expect(filter.ready.value).toBe(true);
    expect(shown.switchable.value).toBe(true);
    expect(filter.query.value).toEqual({ language: ["de"] });
    expect(filter.narrowed.value).toBe(true);
  });

  it("shows every language without a setting, and when nothing can be read", async () => {
    for (const status of [200, 404]) {
      const { filter } = await filterOf({ language: null, status });

      expect(filter.ready.value).toBe(true);
      expect(filter.query.value).toEqual({});
    }
  });

  it("narrows nothing while all content is in one language, also another than the campaign's", async () => {
    for (const languages of [[], ["en"], ["de"]]) {
      const { filter, shown } = await filterOf({ language: "de", languages });

      expect(shown.switchable.value).toBe(false);
      expect(filter.query.value).toEqual({});
    }
  });

  it("lets a person choose for themselves, kept per account and campaign in this browser", async () => {
    const campaign = "5a1c2d4e-5a6b-4c7d-8e9f-0a1b2c3d4e5f";
    const { filter, shown } = await filterOf({ language: "de", campaign });

    shown.choose("en");
    expect(filter.query.value).toEqual({ language: ["en"] });
    expect(localStorage.getItem(`questaria.contentLanguage.${ACCOUNT}.${campaign}`)).toBe("en");

    shown.choose("all");
    expect(filter.query.value).toEqual({});
    expect((await filterOf({ language: "de", campaign })).filter.query.value).toEqual({});
    expect((await filterOf({ language: "de" })).filter.query.value).toEqual({ language: ["de"] });
  });
});
