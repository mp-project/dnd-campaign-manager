import { describe, expect, it } from "vitest";
import { defineComponent, h } from "vue";

import { type MentionSource, useMentionSource } from "@/core/content/mentionSource";
import { SEARCH_CONTENT_KINDS } from "@/core/search/entries";

import { mountWithApp } from "../../helpers/mount";

const KINDS = [
  { id: "notes", assetType: "NOTE" as const, label: "notes.nav.notes" as const, icon: "nav-notizen" as const, routes: {} },
  { id: "lore", assetType: "NOTE" as const, facet: "LORE", label: "notes.nav.lore" as const, icon: "orig-buch" as const, routes: {} },
];

async function sourceWith(prefer: string): Promise<MentionSource> {
  let source!: MentionSource;
  const Host = defineComponent({
    setup() {
      source = useMentionSource({
        campaignId: null,
        members: [
          { userId: "1", displayName: "Jonas Marbach" },
          { userId: "2", displayName: "Mara" },
          { userId: "3", displayName: "Lea" },
        ],
        prefer,
      });
      return () => h("div");
    },
  });
  await mountWithApp(Host, { global: { provide: { [SEARCH_CONTENT_KINDS as symbol]: KINDS } } });
  return source;
}

describe("mention source", () => {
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
});
