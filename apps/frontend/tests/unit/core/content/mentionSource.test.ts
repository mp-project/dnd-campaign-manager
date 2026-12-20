import { QueryClient, VueQueryPlugin } from "@tanstack/vue-query";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { defineComponent, h } from "vue";

const lookups = vi.hoisted(() => [] as string[][]);

vi.mock("@/core/api/client", () => ({
  api: {
    GET: async () => ({ data: { items: [] } }),
    // Only the note "n1" is readable; "gone" was made private or archived meanwhile.
    POST: async (_path: string, init: { body: { ids: string[] } }) => {
      lookups.push(init.body.ids);
      return {
        data: {
          items: init.body.ids
            .filter((id) => id === "n1")
            .map((id) => ({ id, name: "Siegel (aktuell)", assetType: "NOTE", summary: null, facet: null })),
        },
      };
    },
  },
  unwrap: async (request: Promise<{ data: unknown }>) => (await request).data,
}));

import { meQuery } from "@/core/auth/session";
import { type MentionSource, useMentionSource } from "@/core/content/mentionSource";
import { forgetRecentMentions } from "@/core/content/recentMentions";
import { SEARCH_CONTENT_KINDS } from "@/core/search/entries";

import { mountWithApp } from "../../helpers/mount";

const KINDS = [
  { id: "notes", assetType: "NOTE" as const, label: "notes.nav.notes" as const, icon: "nav-notizen" as const, routes: {} },
  { id: "lore", assetType: "NOTE" as const, facet: "LORE", label: "notes.nav.lore" as const, icon: "orig-buch" as const, routes: {} },
];

const MEMBERS = [
  { userId: "1", displayName: "Jonas Marbach" },
  { userId: "2", displayName: "Mara" },
  { userId: "3", displayName: "Lea" },
];

async function sourceWith(prefer: string, signedIn?: { accountId: string; campaignId: string }): Promise<MentionSource> {
  let source!: MentionSource;
  const queryClient = new QueryClient();
  if (signedIn) queryClient.setQueryData(meQuery.queryKey, { id: signedIn.accountId } as never);
  const Host = defineComponent({
    setup() {
      source = useMentionSource({
        campaignId: signedIn?.campaignId ?? null,
        members: MEMBERS,
        prefer,
      });
      return () => h("div");
    },
  });
  await mountWithApp(Host, {
    global: { plugins: [[VueQueryPlugin, { queryClient }]], provide: { [SEARCH_CONTENT_KINDS as symbol]: KINDS } },
  });
  return source;
}

describe("mention source", () => {
  beforeEach(() => {
    localStorage.clear();
    lookups.length = 0;
  });

  it("puts the preferred kind first, then the others, members last", async () => {
    const source = await sourceWith("lore");

    expect(source.sections.value.map((section) => section.id)).toEqual(["all", "lore", "notes", "members"]);
  });

  it("finds members by any part of the name, names starting with the letters first", async () => {
    const source = await sourceWith("notes");
    source.select("members");
    source.term.value = "ma";

    expect(source.results.value.map((item) => item.name)).toEqual(["Mara", "Jonas Marbach"]);
    expect(source.results.value[0]).toMatchObject({ type: "user", id: "2" });
  });

  it("remembers picks as recently used, newest first", async () => {
    const source = await sourceWith("notes");
    source.remember({ id: "2", type: "user", name: "Mara", section: "members" });
    source.remember({ id: "n1", type: "note", name: "Siegel", section: "notes" });

    expect(source.recent.value.map((item) => item.name)).toEqual(["Siegel", "Mara"]);
  });

  it("stores references only, per account and campaign, and drops a list with names", async () => {
    localStorage.setItem("questaria.mentions.recent.c1", JSON.stringify([{ id: "n9", type: "note", name: "GM secret" }]));
    const source = await sourceWith("notes", { accountId: "acc-1", campaignId: "c1" });

    source.remember({ id: "n1", type: "note", name: "Siegel", summary: "Wachs", section: "notes" });
    source.remember({ id: "2", type: "user", name: "Mara", section: "members" });

    expect(localStorage.getItem("questaria.mentions.recent.c1")).toBeNull();
    expect(JSON.parse(localStorage.getItem("questaria.mentions.recent.acc-1.c1")!)).toEqual([
      { id: "2", type: "user" },
      { id: "n1", type: "note" },
    ]);
  });

  it("asks only once the picker shows, then names stored mentions as the viewer may read them now", async () => {
    localStorage.setItem(
      "questaria.mentions.recent.acc-1.c1",
      JSON.stringify([{ id: "gone", type: "note" }, { id: "n1", type: "note" }, { id: "2", type: "user" }, { id: "9", type: "user" }]),
    );
    const source = await sourceWith("notes", { accountId: "acc-1", campaignId: "c1" });

    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(lookups).toEqual([]);
    source.open();
    await vi.waitFor(() => expect(source.recent.value.map((item) => item.name)).toEqual(["Siegel (aktuell)", "Mara"]));
    expect(lookups).toEqual([["gone", "n1"]]);
  });

  it("keeps another account's list apart and forgets every list on a session change", async () => {
    localStorage.setItem("questaria.mentions.recent.acc-1.c1", JSON.stringify([{ id: "2", type: "user" }]));
    localStorage.setItem("questaria.other", "stays");

    const other = await sourceWith("notes", { accountId: "acc-2", campaignId: "c1" });
    expect(other.recent.value).toEqual([]);

    forgetRecentMentions();
    expect(localStorage.getItem("questaria.mentions.recent.acc-1.c1")).toBeNull();
    expect(localStorage.getItem("questaria.other")).toBe("stays");
  });
});
