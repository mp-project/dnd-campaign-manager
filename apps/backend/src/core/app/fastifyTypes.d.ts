import "fastify";

import type { ResolvedActor } from "#core/auth/identity";
import type { CampaignContext, RequestContext } from "#core/http/requestContext";
import type { RoutePermissionConfig } from "#core/http/authorization";
import type { RouteCachePolicy } from "#core/http/httpCache";


declare module "fastify" {
  interface FastifyContextConfig {
    permission?: RoutePermissionConfig;
    /** Reason an API route needs no permission; exactly one of the two must be set. */
    public?: string;
    /** How the browser may keep a GET answer (`#core/http/httpCache`); default `revalidate`. */
    cache?: RouteCachePolicy;
    /** A POST that only reads content (ids in the body): it answers in the language asked for, like a GET. */
    readsContent?: true;
    /**
     * Why a writing `:campaignId` route may run while the campaign is read-only (archived or over
     * its owner's plan), e.g. "restores the campaign" or "reads only"; without it such a route is
     * a 409 then (`#core/campaign/campaignWrites`).
     */
    whileReadOnly?: string;
  }

  interface FastifyRequest {
    /** The signed-in local account, set by the `onRequest` auth hook. */
    authenticatedActor: ResolvedActor | null;
    /** The identity provider's session id of the request, for logs. */
    authSessionId: string | null;
    requestContext: RequestContext;
    campaignContext: CampaignContext | null;
  }
}
