import { api, type ApiData, unwrap } from "@/core/api/client";

export type ContentShare = Extract<ApiData<"listContentShares">["data"][number], { view: "FULL" }>;

/** The route's limit per page; a campaign's shares are few, so all pages are read at once. */
const PAGE_SIZE = 100;

/** Every share of the campaign (game master and editors), newest first. */
export async function listAllContentShares(campaignId: string): Promise<ContentShare[]> {
  const shares: ContentShare[] = [];
  let cursor: string | undefined;
  do {
    const page = await unwrap(
      api.GET("/api/v1/campaigns/{campaignId}/shares", {
        params: { path: { campaignId }, query: { limit: PAGE_SIZE, ...(cursor ? { cursor } : {}) } },
      }),
    );
    shares.push(...page.data.filter((share): share is ContentShare => share.view === "FULL"));
    cursor = page.pageInfo.nextCursor ?? undefined;
  } while (cursor);
  return shares;
}
