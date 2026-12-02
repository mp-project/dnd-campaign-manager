import { describe, expect, it, vi } from "vitest";
import { defineComponent, h, inject, nextTick, ref } from "vue";

// Every lookup waits until the test answers it, so the campaign can change meanwhile.
const pending = vi.hoisted(() => [] as { campaignId: string; ids: string[]; answer: () => void }[]);

vi.mock("@/core/api/client", () => ({
  api: {
    POST: (_path: string, init: { params: { path: { campaignId: string } }; body: { ids: string[] } }) =>
      new Promise((resolve) => {
        pending.push({
          campaignId: init.params.path.campaignId,
          ids: init.body.ids,
          answer: () =>
            resolve({
              data: {
                items: init.body.ids.map((id) => ({ id, name: `${id} in ${init.params.path.campaignId}`, assetType: "NOTE", summary: null, facet: null })),
              },
            }),
        });
      }),
  },
  unwrap: async (request: Promise<{ data: unknown }>) => (await request).data,
}));

import { provideContentMentions } from "@/core/content/contentMentions";
import { MENTION_RESOLVER, type MentionResolver } from "@/core/content/mentions";

import { mountWithApp } from "../../helpers/mount";

describe("content mentions", () => {
  it("drops an answer that comes back for a campaign the page has left", async () => {
    const campaignId = ref("campaign-a");
    let resolve: MentionResolver | undefined;
    const Reader = defineComponent({
      setup() {
        resolve = inject(MENTION_RESOLVER);
        return () => null;
      },
    });
    const Page = defineComponent({
      setup() {
        provideContentMentions(campaignId);
        return () => h(Reader);
      },
    });
    const { wrapper } = await mountWithApp(Page);
    const mention = { type: "note", id: "n1", name: "Siegel" };

    expect(resolve!(mention)).toBeUndefined();
    await vi.waitFor(() => expect(pending).toHaveLength(1));

    campaignId.value = "campaign-b";
    await nextTick();
    pending[0]!.answer();
    await new Promise((settle) => setTimeout(settle, 20));

    // Still unknown in campaign B: asked again there instead of showing campaign A's name.
    expect(resolve!(mention)).toBeUndefined();
    await vi.waitFor(() => expect(pending).toHaveLength(2));
    expect(pending[1]!.campaignId).toBe("campaign-b");
    pending[1]!.answer();
    await vi.waitFor(() => expect(resolve!(mention)).toMatchObject({ name: "n1 in campaign-b" }));
    wrapper.unmount();
  });

  it("plans no lookup after the page is gone", async () => {
    pending.length = 0;
    let resolve: MentionResolver | undefined;
    const Page = defineComponent({
      setup() {
        provideContentMentions("campaign-a");
        return () =>
          h(
            defineComponent({
              setup() {
                resolve = inject(MENTION_RESOLVER);
                return () => null;
              },
            }),
          );
      },
    });
    const { wrapper } = await mountWithApp(Page);

    resolve!({ type: "note", id: "n2", name: "Karte" });
    wrapper.unmount();
    await new Promise((settle) => setTimeout(settle, 30));

    expect(pending).toHaveLength(0);
  });
});
