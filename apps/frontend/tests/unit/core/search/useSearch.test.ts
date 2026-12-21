import { flushPromises } from "@vue/test-utils";
import { afterEach, describe, expect, it, vi } from "vitest";

// The API client keeps the fetch it finds when it is created, so the fake server comes first.
const calls = vi.hoisted(() => {
  const list: string[] = [];
  globalThis.fetch = (async (request: Request) => {
    const url = new URL(request.url);
    list.push(`${url.pathname}${url.search}`);
    return new Response(
      JSON.stringify({
        items: [{ id: "x", assetType: "SPELL", name: `Treffer für ${url.searchParams.get("q")}`, summary: null, status: "ACTIVE", scope: "CAMPAIGN", matched: "name" }],
      }),
      { status: 200, headers: { "content-type": "application/json" } },
    );
  }) as typeof fetch;
  return list;
});

import { defineComponent, h, nextTick, ref } from "vue";

import { SEARCH_DEBOUNCE_MS, searchable, useSearch } from "@/core/search/useSearch";

import { mountWithApp } from "../../helpers/mount";

const CAMPAIGN_ID = "3f1c2d4e-5a6b-4c7d-8e9f-0a1b2c3d4e5f";

afterEach(() => {
  calls.length = 0;
  vi.useRealTimers();
});

describe("useSearch", () => {
  it("searches from two characters, from one within types", () => {
    expect(searchable("f", undefined)).toBe(false);
    expect(searchable(" fe ", undefined)).toBe(true);
    expect(searchable("f", ["SPELL"])).toBe(true);
  });

  it("waits for a pause in typing and asks once for the last term", async () => {
    vi.useFakeTimers();
    const term = ref("");
    let search!: ReturnType<typeof useSearch>;
    await mountWithApp(
      defineComponent({
        setup() {
          search = useSearch({ campaignId: CAMPAIGN_ID, term, types: ["SPELL", "NOTE"] });
          return () => h("div");
        },
      }),
    );

    for (const typed of ["f", "fe", "feu"]) {
      term.value = typed;
      await nextTick();
      vi.advanceTimersByTime(SEARCH_DEBOUNCE_MS / 2);
    }
    expect(calls).toEqual([]);
    expect(search.pending.value).toBe(true);

    vi.advanceTimersByTime(SEARCH_DEBOUNCE_MS);
    vi.useRealTimers();
    await vi.waitFor(() => expect(search.hits.value.map((hit) => hit.name)).toEqual(["Treffer für feu"]));
    await flushPromises();

    expect(calls).toEqual([`/api/v1/campaigns/${CAMPAIGN_ID}/search?q=feu&limit=20&types=SPELL&types=NOTE`]);
    expect(search.pending.value).toBe(false);
  });
});
