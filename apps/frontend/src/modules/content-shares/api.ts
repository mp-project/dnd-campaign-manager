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

/** What a player learns of a share: the content and since when they see it. */
export type RevealedShare = Pick<Extract<ApiData<"listContentShares">["data"][number], { view: "PLAYER" }>, "id" | "asset" | "revealedAt">;

/**
 * The shares that reach the signed-in player, newest reveal first (the server's own order is by
 * share). An administrator playing along gets every share in the full view: those for all players count.
 */
export async function listRevealedShares(campaignId: string): Promise<RevealedShare[]> {
  const shares: RevealedShare[] = [];
  let cursor: string | undefined;
  do {
    const page = await unwrap(
      api.GET("/api/v1/campaigns/{campaignId}/shares", {
        params: { path: { campaignId }, query: { limit: PAGE_SIZE, ...(cursor ? { cursor } : {}) } },
      }),
    );
    for (const share of page.data) {
      if (share.view === "PLAYER") shares.push(share);
      else if (share.audience === "ALL_PLAYERS") shares.push({ id: share.id, asset: share.asset, revealedAt: share.sharedAt });
    }
    cursor = page.pageInfo.nextCursor ?? undefined;
  } while (cursor);
  return shares.sort((left, right) => right.revealedAt.localeCompare(left.revealedAt));
}

/** Who a share reaches: every active player, or the chosen ones (membership ids). */
export type ShareAudience = { audience: ContentShare["audience"]; recipientMemberIds: string[] };

/** Reveals one piece of content (one share per asset; a second is a 409). */
function createContentShare(campaignId: string, assetId: string, audience: ShareAudience) {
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
function updateContentShare(campaignId: string, share: Pick<ContentShare, "id" | "version">, audience: ShareAudience) {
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
function revokeContentShare(campaignId: string, shareId: string) {
  return unwrap(api.DELETE("/api/v1/campaigns/{campaignId}/shares/{shareId}", { params: { path: { campaignId, shareId } } }));
}

/** Who sees a piece of story content, as its editor chooses: game master and editors only, or a share's audience. */
export type ContentAudience = "GM" | ShareAudience["audience"];

/** The share an editor's choice asks for; null for "game master only". */
export function shareAudienceOf(audience: ContentAudience, recipientMemberIds: readonly string[]): ShareAudience | null {
  return audience === "GM"
    ? null
    : { audience, recipientMemberIds: audience === "SELECTED_PLAYERS" ? [...recipientMemberIds] : [] };
}

/** Whether a share already reaches exactly the wanted audience. */
function reaches(share: ContentShare, wanted: ShareAudience): boolean {
  const ids = (list: readonly string[]) => JSON.stringify([...list].sort());
  return share.audience === wanted.audience && ids(share.recipientMemberIds) === ids(wanted.recipientMemberIds);
}

/** Creates, changes or ends the content's share so it reaches `wanted` (null: nobody but the game master). */
async function syncContentShare(
  campaignId: string,
  assetId: string,
  share: ContentShare | null,
  wanted: ShareAudience | null,
): Promise<void> {
  if (!wanted) {
    if (share) await revokeContentShare(campaignId, share.id);
    return;
  }
  if (!share) {
    await createContentShare(campaignId, assetId, wanted);
    return;
  }
  if (!reaches(share, wanted)) await updateContentShare(campaignId, share, wanted);
}

/**
 * Brings the share of content that was just saved in line with its editor. Only active content is
 * shared: content saved as a draft lost its share on the server already (it ends when content leaves
 * ACTIVE), and content that was a draft before had none, whatever an older list still says.
 */
export async function syncSavedContentShare(
  campaignId: string,
  assetId: string,
  saved: { wasActive: boolean; active: boolean; share: ContentShare | null; wanted: ShareAudience | null },
): Promise<void> {
  if (!saved.active) return;
  await syncContentShare(campaignId, assetId, saved.wasActive ? saved.share : null, saved.wanted);
}
