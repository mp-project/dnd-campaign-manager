import { mount } from "@vue/test-utils";
import { infiniteQueryOptions, QueryClient, queryOptions, VueQueryPlugin } from "@tanstack/vue-query";
import { describe, expect, it, vi } from "vitest";
import { defineComponent, h, nextTick, ref } from "vue";

import { useCampaignInfiniteQuery, useCampaignQuery } from "@/core/campaign/campaignQuery";

function setUp(when?: () => boolean) {
  const campaignId = ref<string | null>(null);
  const fetched: string[] = [];
  const factory = (id: string) =>
    queryOptions({
      queryKey: ["campaigns", id, "thing"],
      queryFn: async () => {
        fetched.push(id);
        return id;
      },
    });
  let query!: ReturnType<typeof useCampaignQuery<string>>;
  const Host = defineComponent({
    setup() {
      query = useCampaignQuery(campaignId, factory, when);
      return () => h("div");
    },
  });
  mount(Host, { global: { plugins: [[VueQueryPlugin, { queryClient: new QueryClient() }]] } });
  return { campaignId, fetched, query: () => query };
}

describe("useCampaignQuery", () => {
  it("waits for the campaign instead of asking for an empty id", async () => {
    const { campaignId, fetched, query } = setUp();
    await nextTick();
    expect(fetched).toEqual([]);

    campaignId.value = "c1";
    await vi.waitFor(() => expect(query().data.value).toBe("c1"));
    expect(fetched).toEqual(["c1"]);
  });

  it("also waits while `when` says no", async () => {
    const allowed = ref(false);
    const { campaignId, fetched, query } = setUp(() => allowed.value);
    campaignId.value = "c1";
    await nextTick();
    expect(fetched).toEqual([]);

    allowed.value = true;
    await vi.waitFor(() => expect(query().data.value).toBe("c1"));
  });
});

describe("useCampaignInfiniteQuery", () => {
  it("waits for the campaign, then loads the first page", async () => {
    const campaignId = ref<string | null>(null);
    const fetched: string[] = [];
    let query!: ReturnType<typeof useCampaignInfiniteQuery<string[], Error, unknown, string[], string>>;
    const Host = defineComponent({
      setup() {
        query = useCampaignInfiniteQuery(campaignId, (id) =>
          infiniteQueryOptions({
            queryKey: ["campaigns", id, "list"],
            queryFn: async ({ pageParam }) => {
              fetched.push(`${id}:${pageParam}`);
              return [`${id}-a`];
            },
            initialPageParam: "",
            getNextPageParam: () => undefined,
          }),
        );
        return () => h("div");
      },
    });
    mount(Host, { global: { plugins: [[VueQueryPlugin, { queryClient: new QueryClient() }]] } });
    await nextTick();
    expect(fetched).toEqual([]);

    campaignId.value = "c1";
    await vi.waitFor(() => expect(fetched).toEqual(["c1:"]));
    expect(query.data.value).toMatchObject({ pages: [["c1-a"]] });
  });
});
