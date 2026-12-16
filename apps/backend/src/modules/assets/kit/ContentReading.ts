import type { PublicService } from "#core/app/publicService";
import type { ContentReadPurpose } from "#core/content/access";
import type { ContentView } from "#core/content/viewer";
import { NotFoundError } from "#core/error/http/index";
import type { RequestContext } from "#core/http/requestContext";
import { isSysAdminRole } from "#core/permissions/roles";
import type { AssetsService } from "#src/modules/assets/service/AssetsService";
import type { ContentAccess } from "#src/modules/assets/service/ContentAccess";

/**
 * Where content is read: `campaign` the campaign's own content for its management routes,
 * `catalog` what the campaign may use (its own content too: global content reaches a campaign only
 * as a copy), `system` only global content (administrators only).
 */
export type ContentReadMode = "campaign" | "catalog" | "system";

export type ReadableContent<Found> = {
  found: Found;
  view: ContentView;
  /** Null outside a campaign. */
  access: ContentAccess | null;
};

/** How a module finds one piece of its content, globally or in a campaign. */
type ContentLookups<Found> = {
  global(): Promise<Found>;
  readable(access: ContentAccess, purpose: ContentReadPurpose): Promise<Found>;
  /** The message of the 404 for global content, which only administrators read. */
  notFound: string;
};

/** The purpose a read in a campaign asks the access session for: `MANAGE` for its own routes. */
export function contentReadPurposeOf(mode: ContentReadMode): ContentReadPurpose {
  return mode === "campaign" ? "MANAGE" : "CATALOG";
}

/**
 * Finds content for a read route and decides the view. In a campaign the access session decides
 * (owners, editors and administrators get the full view, players the player view of what they may
 * see; archived content stays in the catalog while the campaign uses it). Outside a campaign only
 * administrators read global content (full view); for everybody else it is a 404.
 */
export async function readContent<Found extends { asset: { status: string } }>(
  assets: PublicService<AssetsService>,
  context: RequestContext,
  mode: ContentReadMode,
  campaignId: string | undefined,
  lookups: ContentLookups<Found>,
): Promise<ReadableContent<Found>> {
  if (mode === "system") {
    assets.assertAuthenticated(context);

    if (!isSysAdminRole(context.systemRole)) {
      throw new NotFoundError(lookups.notFound);
    }

    return { found: await lookups.global(), view: "FULL", access: null };
  }

  const access = await assets.access(context, campaignId as string);
  const found = await lookups.readable(access, contentReadPurposeOf(mode));

  return { found, view: access.isFullView ? "FULL" : "PLAYER", access };
}
