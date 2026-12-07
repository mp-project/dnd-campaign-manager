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

/** Who a share reaches: every active player, or the chosen ones (membership ids). */
export type ShareAudience = { audience: ContentShare["audience"]; recipientMemberIds: string[] };

/** Reveals one piece of content (one share per asset; a second is a 409). */
export function createContentShare(campaignId: string, assetId: string, audience: ShareAudience) {
  return unwrap(
    api.POST("/api/v1/campaigns/{campaignId}/shares", {
      params: { path: { campaignId } },
      body: {
        assetId,
        audience: audience.audience,
        ...(audience.audience === "SELECTED_PLAYERS" ? { recipientMemberIds: audience.recipientMemberIds } : {}),
      },
    }),
  );
}

/** Changes who a share reaches; `expectedVersion` is the share's. */
export function updateContentShare(campaignId: string, share: Pick<ContentShare, "id" | "version">, audience: ShareAudience) {
  return unwrap(
    api.PATCH("/api/v1/campaigns/{campaignId}/shares/{shareId}", {
      params: { path: { campaignId, shareId: share.id } },
      body: {
        audience: audience.audience,
        recipientMemberIds: audience.audience === "SELECTED_PLAYERS" ? audience.recipientMemberIds : [],
        expectedVersion: share.version,
      },
    }),
  );
}

/** Ends a share; the content is the game master's again. */
export function revokeContentShare(campaignId: string, shareId: string) {
  return unwrap(api.DELETE("/api/v1/campaigns/{campaignId}/shares/{shareId}", { params: { path: { campaignId, shareId } } }));
}
