import { flushPromises } from "@vue/test-utils";
import { afterEach, describe, expect, it, vi } from "vitest";
import { defineComponent, h, ref } from "vue";

const server = vi.hoisted(() => {
  const state = { calls: [] as string[] };
  globalThis.fetch = (async (request: Request) => {
    state.calls.push(new URL(request.url).pathname);
    return new Response(JSON.stringify({ data: [], meta: { nextCursor: null } }), { headers: { "content-type": "application/json" } });
  }) as typeof fetch;
  return state;
});

import { QueryClient, VueQueryPlugin } from "@tanstack/vue-query";

import type { GameTable } from "@/modules/game-table/api";
import { type TableChapters, useTableChapters } from "@/modules/game-table/chapters";

import { mountWithApp } from "../../helpers/mount";

async function mountChapters(): Promise<TableChapters> {
  let chapters!: TableChapters;
  const table = ref({ session: { id: "session" }, scene: null } as unknown as GameTable);
  const Host = defineComponent({
    setup() {
      chapters = useTableChapters(
        () => "campaign",
        () => table.value,
      );
      return () => h("div");
    },
  });
  await mountWithApp(Host, { global: { plugins: [[VueQueryPlugin, { queryClient: new QueryClient() }]] } });
  return chapters;
}

afterEach(() => (server.calls.length = 0));

describe("chapters of the game table", () => {
  it("loads only the scene at first and another chapter once it is pointed at, each once", { timeout: 30_000 }, async () => {
    const chapters = await mountChapters();
    await vi.waitFor(() => expect(chapters.status.scene).toBe("ready"), 10_000);
    expect(chapters.status.notes).toBe("idle");
    expect(server.calls.some((path) => path.endsWith("/notes"))).toBe(false);

    void chapters.prepare("notes");
    expect(chapters.status.notes).toBe("loading");
    await vi.waitFor(() => expect(chapters.status.notes).toBe("ready"), 10_000);
    await chapters.open("notes");
    await flushPromises();

    expect(chapters.current.value).toBe("notes");
    expect(server.calls.filter((path) => path.endsWith("/notes"))).toHaveLength(1);
    expect(chapters.components.chronicle).toBeUndefined();
  });

  it("opens the chapter asked for last", async () => {
    const chapters = await mountChapters();
    await Promise.all([chapters.open("group"), chapters.open("preparation")]);
    expect(chapters.current.value).toBe("preparation");
  });
});
