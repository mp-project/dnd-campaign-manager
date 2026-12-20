import { QueryClient, VueQueryPlugin } from "@tanstack/vue-query";
import { flushPromises, mount } from "@vue/test-utils";
import { afterEach, describe, expect, it, vi } from "vitest";
import { defineComponent, ref } from "vue";

import type { ChapterId, TableChapters } from "@/modules/game-table/chapters";
import { useTableCharacters } from "@/modules/game-table/tableCharacters";

const row = (id: string, name: string, playerId: string | null, status = "ACTIVE") => ({ id, assetId: `asset-${id}`, name, playerId, status, view: "FULL" });

vi.mock("@/core/i18n", () => ({ useAppI18n: () => ({ t: (key: string) => key }) }));
vi.mock("@/modules/characters/api", () => ({
  listCharacters: async () => ({
    data: [row("c", "Mira", "u1"), row("a", "Borin", "u2"), row("x", "Ohne Spieler", null), row("y", "Entwurf", "u1", "DRAFT")],
  }),
  getCharacter: async (_campaign: string, id: string) => ({ id, view: "FULL" }),
}));
vi.mock("@/modules/characters/components/CharacterSpread.vue", () => ({ default: { template: "<div />" } }));
vi.mock("@/modules/characters/portraits", () => ({ useCharacterPortraits: () => () => null }));

async function setUp() {
  const current = ref<ChapterId>("scene");
  const open = vi.fn(async (id: ChapterId) => void (current.value = id));
  let characters!: ReturnType<typeof useTableCharacters>;
  const wrapper = mount(
    defineComponent({
      setup() {
        characters = useTableCharacters(() => "campaign", {
          playing: () => true,
          playerName: (id) => ({ u1: "Lea", u2: "Jonas" })[id],
          chapters: { current, open } as unknown as TableChapters,
        });
        return () => null;
      },
    }),
    { global: { plugins: [[VueQueryPlugin, { queryClient: new QueryClient() }]] } },
  );
  await flushPromises();
  return { characters, current, wrapper };
}

describe("useTableCharacters", () => {
  afterEach(() => vi.clearAllMocks());

  it("shows active characters with a player, by name", async () => {
    const { characters } = await setUp();
    expect(characters.entries.value.map(({ name, player }) => [name, player])).toEqual([
      ["Borin", "Jonas"],
      ["Mira", "Lea"],
    ]);
  });

  it("opens one, exchanges it and closes it when chosen again", async () => {
    const { characters } = await setUp();
    await characters.toggle("a");
    expect(characters.open.value?.name).toBe("Borin");
    await characters.toggle("c");
    expect(characters.open.value?.name).toBe("Mira");
    await characters.toggle("c");
    expect(characters.open.value).toBeNull();
  });

  it("closes for a chapter, also for the one below", async () => {
    const { characters, current } = await setUp();
    await characters.toggle("a");
    current.value = "group";
    expect(characters.open.value).toBeNull();
    await characters.toggle("a");
    await characters.chapters.open("group");
    expect(characters.open.value).toBeNull();
  });
});
