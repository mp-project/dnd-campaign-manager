import { QueryClient } from "@tanstack/vue-query";
import { describe, expect, it } from "vitest";

import { campaignKey, followHistory } from "@/core/api/queryClient";

describe("followHistory", () => {
  it("marks a campaign's history stale when anything else of it is invalidated", async () => {
    const queryClient = new QueryClient();
    const stop = followHistory(queryClient);
    const history = campaignKey("c1", "history", "asset", "a1");
    const other = campaignKey("c2", "history", "asset", "a2");
    queryClient.setQueryData(history, []);
    queryClient.setQueryData(other, []);
    queryClient.setQueryData(campaignKey("c1", "media"), []);

    await queryClient.invalidateQueries({ queryKey: campaignKey("c1", "media") });
    await Promise.resolve();

    expect(queryClient.getQueryState(history)?.isInvalidated).toBe(true);
    expect(queryClient.getQueryState(other)?.isInvalidated).toBe(false);
    stop();
  });
});
