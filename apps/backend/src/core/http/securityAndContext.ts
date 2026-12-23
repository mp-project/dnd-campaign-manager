import { useStartLanguage } from "#core/content/shownLanguage";
import cors from "@fastify/cors";
import rateLimit from "@fastify/rate-limit";
import { LOG_EVENTS } from "#core/log/catalog/index";
import { logEvent } from "#core/log/events/index";
import { warnFallback } from "#core/log/warnFallback";
import { forgetNotedSignIns, noteSignIn } from "#core/auth/signIns";
import { SUPPORT_EDIT_HEADER, supportEditsOf } from "#core/campaign/supportView";
import { READS_ONLY } from "#core/campaign/campaignWrites";
import { VIEW_AS_HEADER, VIEW_AS_PLAYERS, VIEW_AS_PLAYERS_ACTOR_ID, mayViewAs, viewAsTargetOf } from "#core/campaign/viewAs";
import { ForbiddenError, NotFoundError } from "#core/error/http/index";
import type { FastifyInstance, FastifyRequest } from "fastify";

import type { AppContainer, CampaignAccessFacts } from "#core/app/container";
import type { ProcessMemory } from "#core/app/processMemory";
import type { ResolvedActor } from "#core/auth/identity";
import type { AppEnv } from "#core/env";
import type { Redis } from "#core/redis/client";
import { uuidDto } from "#core/http/dto";
import { ROUTE_RATE_LIMIT, buildRateLimitKey } from "#core/http/rateLimit";
import { SYSTEM_ROLE, isSysAdminRole } from "#core/permissions/roles";
import type { CampaignContext, RequestContext } from "#core/http/requestContext";

function extractBearerToken(request: FastifyRequest): string | null {
  const authorizationHeader = request.headers.authorization;

  if (!authorizationHeader || !authorizationHeader.startsWith("Bearer ")) {
    return null;
  }

  return authorizationHeader.slice("Bearer ".length).trim() || null;
}

/**
 * Resolves campaign access facts from the campaign fact port; null when the campaign doesn't exist
 * (or no port is installed).
 *
 * @param container Application container with optional campaign fact port.
 * @param campaignId Target campaign id.
 * @param actorId Actor id from request context.
 * @returns Campaign access facts used to build campaign context.
 */
async function resolveCampaignAccessFacts(
  container: AppContainer,
  campaignId: string,
  actorId: string | null,
): Promise<CampaignAccessFacts | null> {
  return container.ports.campaignFactPort.resolveCampaignAccess({ campaignId, actorId });
}

/**
 * Extracts campaign id from route params first, then fallback header.
 *
 * @param request Fastify request.
 * @returns Campaign id or null when no campaign scope (or no valid UUID) is provided.
 */
function extractCampaignId(request: FastifyRequest): string | null {
  const params = request.params as Record<string, unknown>;
  const campaignIdFromParams =
    params && typeof params.campaignId === "string" ? params.campaignId : null;

  const campaignIdHeader = request.headers["x-campaign-id"];
  const campaignId =
    campaignIdFromParams ??
    (typeof campaignIdHeader === "string" && campaignIdHeader.trim()
      ? campaignIdHeader.trim()
      : null);

  // Context resolution runs before schema validation; malformed ids are left to the route
  // schema (400) instead of reaching the database.
  return campaignId && uuidDto.safeParse(campaignId).success ? campaignId : null;
}

/** Every method the API's routes take; the plugin's default allows only GET, HEAD and POST across origins. */
const CORS_METHODS = ["GET", "HEAD", "POST", "PUT", "PATCH", "DELETE"];
/** Response headers the frontend reads beyond the ones every browser shares (the wait after a 429). */
const CORS_EXPOSED_HEADERS = ["Retry-After"];

/**
 * Registers global rate limiting and CORS policies.
 *
 * @param app Fastify app instance.
 * @param env Validated application environment.
 * @param redis Shared store for the rate limits; without it each process counts on its own.
 * @param memory Forgetting it starts new counters when the process counts on its own.
 */
export function registerSecurityPlugins(
  app: FastifyInstance,
  env: AppEnv,
  redis: Redis | undefined,
  memory: ProcessMemory,
): void {
  // The plugin's own store can't be emptied; a new generation in the key starts fresh counters,
  // and the old ones leave the store's LRU.
  let generation = 0;

  if (!redis) memory.register(() => (generation += 1));

  app.register(rateLimit, {
    global: true,
    ...ROUTE_RATE_LIMIT,
    keyGenerator: redis
      ? buildRateLimitKey
      : (request) => `${generation}:${buildRateLimitKey(request)}`,
    // With Redis the limits hold across all API instances; without it per process. One entry per
    // user and route; the default of 5000 in memory would evict active counters.
    ...(redis ? { redis, nameSpace: "rate-limit:" } : { cache: 50_000 }),
    // An unreachable Redis lets requests through instead of stopping the API.
    skipOnError: true,
  });

  app.register(cors, {
    origin:
      env.CORS_ORIGIN === "*"
        ? true
        : env.CORS_ORIGIN.split(",").map((value) => value.trim()),
    credentials: true,
    methods: CORS_METHODS,
    exposedHeaders: CORS_EXPOSED_HEADERS,
  });
}

/**
 * Authenticates a request: the identity port confirms the provider's session token, the account
 * port maps it to the local account (creating it on the first request) and supplies the current
 * role. A valid token of a locked or disabled account is no identity. Without both ports nobody
 * is signed in.
 *
 * @param request Fastify request to enrich with auth fields.
 * @param container Application container holding the identity and account ports.
 */
async function authenticate(
  request: FastifyRequest,
  container: AppContainer,
): Promise<void> {
  request.authenticatedActor = null;
  request.authSessionId = null;

  const { identityPort, accountPort } = container.ports;

  const token = extractBearerToken(request);

  if (!identityPort || !accountPort || !token) {
    return;
  }

  const identity = await identityPort.verifyToken(token);

  if (!identity) {
    logEvent(LOG_EVENTS.security.tokenRejected, { reason: "not_verified" }, { outcome: "denied" });
    return;
  }

  const actor = await accountPort.resolveActor(identity);

  if (!actor) {
    logEvent(LOG_EVENTS.security.tokenRejected, { reason: "no_active_account" }, { outcome: "denied" });
    return;
  }

  request.authenticatedActor = actor;
  request.authSessionId = identity.sessionId;

  try {
    await noteSignIn(container.ports.cacheStore, identity, actor, accountPort.noteSignIn?.bind(accountPort));
  } catch (error) {
    // Logging a sign-in must never refuse the request it came with.
    warnFallback(error, "Could not note the sign-in");
  }
}

/**
 * Registers request decorations and onRequest auth hook.
 *
 * @param app Fastify app instance.
 * @param container Application container holding the identity and account ports.
 */
export function registerAuthPlugin(app: FastifyInstance, container: AppContainer): void {
  app.decorateRequest("authenticatedActor", null as ResolvedActor | null);
  app.decorateRequest("authSessionId", null as string | null);
  container.memory.register(() => forgetNotedSignIns(container.ports.cacheStore));

  app.addHook("onRequest", async (request) => {
    await authenticate(request, container);
  });
}

/**
 * Builds request-level actor context from verified auth data.
 *
 * @param request Fastify request.
 * @returns Request context with actor and system role.
 */
function resolveRequestContext(request: FastifyRequest): RequestContext {
  if (!request.authenticatedActor) {
    return {
      actorId: null,
      systemRole: SYSTEM_ROLE.USER,
    };
  }

  const supportEdits = supportEditsOf(request.authenticatedActor.systemRole, request.headers[SUPPORT_EDIT_HEADER]);

  return {
    actorId: request.authenticatedActor.actorId,
    systemRole: request.authenticatedActor.systemRole,
    ...(supportEdits.length ? { supportEdits } : {}),
  };
}

/**
 * Registers requestContext decoration and preValidation population hook.
 *
 * @param app Fastify app instance.
 */
export function registerRequestContextPlugin(app: FastifyInstance): void {
  app.decorateRequest("requestContext", null as unknown as RequestContext);

  // preValidation, so authentication and authorization run before request schema validation.
  app.addHook("preValidation", async (request) => {
    request.requestContext = resolveRequestContext(request);
  });
}

/**
 * Resolves campaign-scoped context and effective permissions for a request.
 *
 * @param request Fastify request.
 * @param container Application container.
 * @returns Campaign context or null when request is not campaign-scoped.
 */
async function resolveCampaignContext(
  request: FastifyRequest,
  container: AppContainer,
): Promise<CampaignContext | null> {
  const campaignId = extractCampaignId(request);

  if (!campaignId) {
    return null;
  }

  const asked = request.requestContext;
  const viewed = await viewAsPlayer(request, container, campaignId);
  const baseContext = viewed?.context ?? asked;
  const found = viewed?.facts ?? (await resolveCampaignAccessFacts(container, campaignId, baseContext.actorId));
  const accessFacts: CampaignAccessFacts = found ?? {
    campaignId,
    rulesetId: "ruleset-default",
    campaignMemberId: null,
    membershipActive: false,
    campaignRole: null,
  };

  if (found) {
    await useStartLanguage(async () => (await container.ports.contentLanguage?.startLanguageOf(found.campaignId)) ?? null);
    // Use cases read the campaign from here instead of looking it up again.
    request.requestContext = {
      ...baseContext,
      campaign: {
        campaignId: found.campaignId,
        rulesetId: found.rulesetId,
        campaignRole: found.membershipActive ? found.campaignRole : null,
      },
    };
  }

  const campaignContext: CampaignContext = {
    ...(baseContext.viewAs ? { viewAs: baseContext.viewAs } : {}),
    actorId: baseContext.actorId,
    systemRole: baseContext.systemRole,
    ...(baseContext.supportEdits ? { supportEdits: baseContext.supportEdits } : {}),
    campaignId: accessFacts.campaignId,
    rulesetId: accessFacts.rulesetId,
    campaignMemberId: accessFacts.membershipActive
      ? accessFacts.campaignMemberId
      : null,
    campaignRole: accessFacts.membershipActive ? accessFacts.campaignRole : null,
    permissions: [],
  };

  campaignContext.permissions =
    container.ports.permissionService.listEffectivePermissions(campaignContext);

  return campaignContext;
}

/**
 * The request as a player sees the campaign (`VIEW_AS_HEADER`), only on routes of the campaign
 * itself and only for reading: game master, editors and administrators name an active player, or
 * every player at once. Null without the header; refused (403 `viewAsNotAllowed`, `viewAsReadOnly`;
 * 404 for who is no player there) otherwise.
 */
async function viewAsPlayer(
  request: FastifyRequest,
  container: AppContainer,
  campaignId: string,
): Promise<{ context: RequestContext; facts: CampaignAccessFacts } | null> {
  const target = viewAsTargetOf(request.headers[VIEW_AS_HEADER]);
  const params = request.params as Record<string, unknown> | undefined;

  if (!target || typeof params?.campaignId !== "string") return null;

  const asked = request.requestContext;
  const own = await resolveCampaignAccessFacts(container, campaignId, asked.actorId);
  const ownRole = own?.membershipActive ? own.campaignRole : null;

  if (!own || (!ownRole && !isSysAdminRole(asked.systemRole))) throw new NotFoundError("Campaign not found");
  if (!asked.actorId || !mayViewAs(asked.systemRole, ownRole)) {
    throw new ForbiddenError("Only those who lead the campaign see it as a player", { reason: "viewAsNotAllowed" });
  }

  const config = request.routeOptions.config as { whileReadOnly?: string } | undefined;

  if (request.method !== "GET" && request.method !== "HEAD" && config?.whileReadOnly !== READS_ONLY) {
    throw new ForbiddenError("Seeing a campaign as a player changes nothing", { reason: "viewAsReadOnly" });
  }

  const player = target === VIEW_AS_PLAYERS ? null : await resolveCampaignAccessFacts(container, campaignId, target);

  if (player && (!player.membershipActive || player.campaignRole !== "PLAYER")) throw new NotFoundError("Player not found");

  return {
    context: {
      actorId: target === VIEW_AS_PLAYERS ? VIEW_AS_PLAYERS_ACTOR_ID : target,
      systemRole: SYSTEM_ROLE.USER,
      viewAs: { actorId: asked.actorId, systemRole: asked.systemRole, campaignRole: ownRole },
    },
    facts: player ?? { ...own, campaignMemberId: null, membershipActive: true, campaignRole: "PLAYER" },
  };
}

/**
 * Registers campaignContext decoration and preValidation resolution hook.
 *
 * @param app Fastify app instance.
 * @param container Application container.
 */
export function registerCampaignContextPlugin(
  app: FastifyInstance,
  container: AppContainer,
): void {
  app.decorateRequest("campaignContext", null as CampaignContext | null);

  app.addHook("preValidation", async (request) => {
    request.campaignContext = await resolveCampaignContext(request, container);
  });
}
