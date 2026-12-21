import { beforeEach, describe, expect, it, vi } from "vitest";

const server = vi.hoisted(() => {
  const state = { shares: [] as unknown[] };
  globalThis.fetch = (async () =>
    new Response(JSON.stringify({ data: state.shares, pageInfo: { nextCursor: null } }), {
      status: 200,
      headers: { "content-type": "application/json" },
    })) as typeof fetch;
  return state;
});

import { currentOwnCharacter, rememberCharacter } from "@/modules/characters/myCharacter";
import { listRevealedShares } from "@/modules/content-shares/api";

const asset = (id: string) => ({ id, assetType: "LOCATION", title: id });

describe("the cards on the players' board", () => {
  it("lists what a player was shown, newest first", async () => {
    server.shares = [
      { id: "1", view: "PLAYER", asset: asset("harbor"), revealedAt: "2026-12-01T10:00:00Z" },
      { id: "2", view: "PLAYER", asset: asset("tower"), revealedAt: "2026-12-02T10:00:00Z" },
    ];
    expect((await listRevealedShares("c")).map((share) => share.asset.id)).toEqual(["tower", "harbor"]);
  });

  it("counts for an administrator playing along what all players see", async () => {
    server.shares = [
      { id: "1", view: "FULL", audience: "ALL_PLAYERS", asset: asset("harbor"), sharedAt: "2026-12-01T10:00:00Z" },
      { id: "2", view: "FULL", audience: "SELECTED_PLAYERS", asset: asset("tower"), sharedAt: "2026-12-02T10:00:00Z" },
    ];
    expect(await listRevealedShares("c")).toEqual([{ id: "1", asset: asset("harbor"), revealedAt: "2026-12-01T10:00:00Z" }]);
  });
});

describe("the character in the board's bar", () => {
  beforeEach(() => localStorage.clear());

  it("is the one last opened, else the first", () => {
    const own = [{ id: "aria" }, { id: "brom" }];

    expect(currentOwnCharacter("c", own)?.id).toBe("aria");
    rememberCharacter("c", "brom");
    expect(currentOwnCharacter("c", own)?.id).toBe("brom");
    rememberCharacter("c", "gone");
    expect(currentOwnCharacter("c", own)?.id).toBe("aria");
    expect(currentOwnCharacter("c", [])).toBeNull();
  });
});
