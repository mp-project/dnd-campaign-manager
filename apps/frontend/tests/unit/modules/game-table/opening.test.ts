import { QueryClient } from "@tanstack/vue-query";
import { afterEach, describe, expect, it, vi } from "vitest";

import { campaignFlagsQuery } from "@/modules/campaign-state/queries";
import * as api from "@/modules/game-table/api";
import { openedGameTableQuery } from "@/modules/game-table/queries";
import { sessionQuery } from "@/modules/sessions/queries";
import { storylineQuery, storylineSectionQuery } from "@/modules/storylines/queries";

describe("opening the game table", () => {
  afterEach(() => vi.restoreAllMocks());

  it("brings the first page's data along once, then only the table", async () => {
    const table = { session: { id: "s" } } as unknown as api.GameTable;
    const opening = {
      table,
      session: { id: "s" },
      section: { id: "scene", storylineId: "story" },
      storyline: { id: "story" },
      flags: [{ id: "flag" }],
    } as unknown as Awaited<ReturnType<typeof api.getGameTableOpening>>;
    const open = vi.spyOn(api, "getGameTableOpening").mockResolvedValue(opening);
    const reload = vi.spyOn(api, "getGameTable").mockResolvedValue(table);
    const client = new QueryClient();

    await client.fetchQuery(openedGameTableQuery("c"));
    expect(client.getQueryData(sessionQuery("c", "s").queryKey)).toBe(opening.session);
    expect(client.getQueryData(storylineQuery("c", "story").queryKey)).toBe(opening.storyline);
    expect(client.getQueryData(storylineSectionQuery("c", "story", "scene").queryKey)).toBe(opening.section);
    expect(client.getQueryData(campaignFlagsQuery("c").queryKey)).toBe(opening.flags);

    await client.fetchQuery(openedGameTableQuery("c"));
    expect(open).toHaveBeenCalledTimes(1);
    expect(reload).toHaveBeenCalledTimes(1);
  });
});
