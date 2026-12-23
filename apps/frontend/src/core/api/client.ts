import createClient, { type Client } from "openapi-fetch";

import { createAuthFetch, type SessionExpiredListener, type SessionTokenSource } from "@/core/api/authFetch";
import { networkError, toApiError } from "@/core/api/errors";
import { sessionToken } from "@/core/auth/clerk";
import { chosenContentLanguage } from "@/core/content/languageChoice";
import { supportEditHeaders } from "@/core/campaign/supportEdit";
import { viewAsHeaders } from "@/core/campaign/viewAs";
import { noteRecent } from "@/core/log/recentLog";
import { trackApiAction } from "@/core/telemetry/analytics";
import type { operations, paths } from "@/core/api/generated/schema";

/**
 * The typed API client. Paths, parameters, bodies and responses come from the generated OpenAPI
 * types (`npm run api:types`), so a changed backend route is a compile error here.
 *
 *   const campaign = await unwrap(api.GET("/api/v1/campaigns/{campaignId}", {
 *     params: { path: { campaignId } },
 *   }));
 */
export type ApiClient = Client<paths>;

type JsonOf<R> = R extends { content: { "application/json": infer T } } ? T : never;

/** JSON body of an operation's success answer, by operation id: `ApiData<"getCampaignById">`. */
export type ApiData<Operation extends keyof operations> = operations[Operation]["responses"] extends infer R
  ? R extends { 200: infer Ok }
    ? JsonOf<Ok>
    : R extends { 201: infer Created }
      ? JsonOf<Created>
      : never
  : never;

const sessionExpiredListeners = new Set<SessionExpiredListener>();

/** Called once per expired session (a fresh token is refused too); returns the unsubscribe function. */
export function onSessionExpired(listener: SessionExpiredListener): () => void {
  sessionExpiredListeners.add(listener);
  return () => sessionExpiredListeners.delete(listener);
}

/**
 * The OpenAPI paths contain the `/api/v1` prefix, so the client's base is the API origin.
 * `VITE_API_BASE_URL` keeps naming the versioned base (`…/api/v1`) like before.
 */
export function apiOrigin(apiBaseUrl: string): string {
  return apiBaseUrl.replace(/\/+$/, "").replace(/\/api\/v1$/, "");
}

const CONTENT_LANGUAGE_HEADER = "x-content-language";

export function createApiClient(options: {
  apiBaseUrl: string;
  sessionToken: SessionTokenSource;
  fetch?: typeof globalThis.fetch;
  headers?: () => Record<string, string>;
  /** The language content of a campaign is asked for in; none leaves it to the campaign. */
  contentLanguage?: (campaignId: string) => string | null;
  /** Headers for the requests of one campaign (a player's view of it). */
  campaignHeaders?: (campaignId: string) => Record<string, string>;
}): ApiClient {
  const authFetch = createAuthFetch({
    sessionToken: options.sessionToken,
    ...(options.fetch ? { fetch: options.fetch } : {}),
    onSessionExpired: () => sessionExpiredListeners.forEach((listener) => listener()),
    ...(options.headers ? { headers: options.headers } : {}),
  });

  const client = createClient<paths>({
    baseUrl: apiOrigin(options.apiBaseUrl),
    fetch: authFetch,
  });
  client.use({
    onRequest({ request, params }) {
      const campaignId = (params.path as { campaignId?: unknown } | undefined)?.campaignId;
      if (typeof campaignId !== "string") return undefined;
      const language = options.contentLanguage?.(campaignId);
      const headers = options.campaignHeaders?.(campaignId) ?? {};
      if (!language && Object.keys(headers).length === 0) return undefined;
      if (language) request.headers.set(CONTENT_LANGUAGE_HEADER, language);
      for (const [name, value] of Object.entries(headers)) request.headers.set(name, value);
      return request;
    },
    async onResponse({ request, response, schemaPath }) {
      if (response.ok) {
        trackApiAction(request.method, schemaPath);
        return;
      }
      // The code is in the body, which the caller still reads: a copy is read here.
      const body: unknown = await response
        .clone()
        .json()
        .catch(() => null);
      const error = toApiError(response, body);
      trackApiAction(request.method, schemaPath, error.code);
      noteRecent(response.status >= 500 ? "error" : "warn", request.method, schemaPath, response.status, error.code, error.requestId ?? "");
    },
    onError({ request, schemaPath }) {
      trackApiAction(request.method, schemaPath, "NETWORK_ERROR");
      noteRecent("error", request.method, schemaPath, "NETWORK_ERROR");
    },
  });
  return client;
}

export const api: ApiClient = createApiClient({
  apiBaseUrl: import.meta.env.VITE_API_BASE_URL ?? "/api/v1",
  sessionToken,
  headers: supportEditHeaders,
  contentLanguage: chosenContentLanguage,
  campaignHeaders: viewAsHeaders,
});

/**
 * Asks for content as its author wrote it, never in a translation: for everything whose answer is
 * changed and sent back (editors, ticking off a goal), which would store the translation as the original.
 */
export const originalApi: ApiClient = createApiClient({
  apiBaseUrl: import.meta.env.VITE_API_BASE_URL ?? "/api/v1",
  sessionToken,
  headers: supportEditHeaders,
  contentLanguage: () => "original",
  campaignHeaders: viewAsHeaders,
});

type ClientResult<T> = { data?: T; error?: unknown; response: Response };

/**
 * Turns a client call into its data or a thrown `ApiError`, the shape Vue Query expects.
 * A missing response (offline, server down) becomes `NETWORK_ERROR`.
 */
export async function unwrap<T>(call: Promise<ClientResult<T>>): Promise<T> {
  let result: ClientResult<T>;

  try {
    result = await call;
  } catch (cause) {
    throw networkError(cause);
  }

  if (!result.response.ok) {
    throw toApiError(result.response, result.error);
  }

  // 204 and other empty answers have no data; their type says so (`never`/`undefined`).
  return result.data as T;
}
