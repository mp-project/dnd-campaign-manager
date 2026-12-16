import type { PublicService } from "#core/app/publicService";
import type { ContentReadPurpose } from "#core/content/access";
import type { ContentView } from "#core/content/viewer";
import type { RequestContext } from "#core/http/requestContext";
import type { AssetsService } from "#src/modules/assets/service/AssetsService";
import type { ContentAccess } from "#src/modules/assets/service/ContentAccess";

/**
 * Where content is read: `campaign` the campaign's own content for its management routes,
 * `catalog` what the campaign may use (global content reaches a campaign only as a copy).
 */
export type ContentReadMode = "campaign" | "catalog";

export type ReadableContent<Found> = {
  found: Found;
  view: ContentView;
  access: ContentAccess;
};

/** How a module finds one piece of its content in a campaign. */
type ContentLookups<Found> = {
  readable(access: ContentAccess, purpose: ContentReadPurpose): Promise<Found>;
};

/** The purpose a read in a campaign asks the access session for: `MANAGE` for its own routes. */
export function contentReadPurposeOf(mode: ContentReadMode): ContentReadPurpose {
  return mode === "campaign" ? "MANAGE" : "CATALOG";
}

/**
 * Finds content for a read route and decides the view. In a campaign the access session decides
 * (owners, editors and administrators get the full view, players the player view of what they may
 * see; archived content stays in the catalog while the campaign uses it).
 */
export async function readContent<Found extends { asset: { status: string } }>(
  assets: PublicService<AssetsService>,
  context: RequestContext,
  mode: ContentReadMode,
  campaignId: string,
  lookups: ContentLookups<Found>,
): Promise<ReadableContent<Found>> {
  const access = await assets.access(context, campaignId);
  const found = await lookups.readable(access, contentReadPurposeOf(mode));

  return { found, view: access.isFullView ? "FULL" : "PLAYER", access };
}
