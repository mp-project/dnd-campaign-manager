import { QueryObserver } from "@tanstack/vue-query";
import { describe, expect, it, vi } from "vitest";

import { campaignKey, FollowingQueryClient } from "@/core/api/queryClient";

describe("data following the campaign", () => {
  it("marks a campaign's history stale when anything else of it is invalidated, loaded or not", async () => {
    const queryClient = new FollowingQueryClient();
    const history = campaignKey("c1", "history", "asset", "a1");
    const other = campaignKey("c2", "history", "asset", "a2");
    queryClient.setQueryData(history, []);
    queryClient.setQueryData(other, []);

    await queryClient.invalidateQueries({ queryKey: campaignKey("c1", "media") });

    expect(queryClient.getQueryState(history)?.isInvalidated).toBe(true);
    expect(queryClient.getQueryState(other)?.isInvalidated).toBe(false);
  });

  it("reloads an open frame once for changes shortly after another, and not with the game table", async () => {
    const queryClient = new FollowingQueryClient();
    const frame = campaignKey("c1", "frame", "a1", "window");
    const load = vi.fn(async () => "frame");
    const close = new QueryObserver(queryClient, { queryKey: frame, queryFn: load, staleTime: Infinity }).subscribe(() => {});
    await vi.waitFor(() => expect(queryClient.getQueryData(frame)).toBe("frame"));
    load.mockClear();

    await queryClient.invalidateQueries({ queryKey: campaignKey("c1", "game-table") });
    expect(load).toHaveBeenCalledTimes(0);

    await queryClient.invalidateQueries({ queryKey: campaignKey("c1") });
    expect(load).toHaveBeenCalledTimes(1);

    void queryClient.invalidateQueries({ queryKey: campaignKey("c1", "npcs") });
    await new Promise((resolve) => setTimeout(resolve, 50));
    await queryClient.invalidateQueries({ queryKey: campaignKey("c1", "quests") });
    expect(queryClient.getQueryState(frame)?.isInvalidated).toBe(true);
    await vi.waitFor(() => expect(load).toHaveBeenCalledTimes(2));
    await new Promise((resolve) => setTimeout(resolve, 600));
    expect(load).toHaveBeenCalledTimes(2);
    close();
  });
});
