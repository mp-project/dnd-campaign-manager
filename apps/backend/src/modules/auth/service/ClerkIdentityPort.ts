import { createClerkClient, verifyToken, type ClerkClient } from "@clerk/backend";
import { isClerkAPIResponseError, TokenVerificationErrorReason } from "@clerk/backend/errors";

import type { ExternalIdentity, ExternalUser, IdentityPort } from "#core/auth/identity";
import type { AppEnv } from "#core/env";
import { ServiceUnavailableError } from "#core/error/http/index";
import { warnFallback } from "#core/log/warnFallback";

/** The parts of a Clerk user (API resource or webhook payload) the app reads. */
type ClerkUserJson = {
  id: string;
  primary_email_address_id: string | null;
  email_addresses: ReadonlyArray<{
    id: string;
    email_address: string;
    verification: { status: string } | null;
  }>;
  first_name: string | null;
  last_name: string | null;
  username: string | null;
  locale?: string | null;
  timezone?: string | null;
  unsafe_metadata?: Record<string, unknown> | null;
};

function stringOrNull(value: unknown): string | null {
  return typeof value === "string" && value.trim() ? value.trim() : null;
}

/**
 * Maps a Clerk user to what the app copies. Language and time zone come from Clerk's own fields,
 * else from what the sign-up form put into `unsafeMetadata`; the account service checks both.
 */
export function toExternalUser(user: ClerkUserJson): ExternalUser {
  const primary = user.email_addresses.find(
    (address) => address.id === user.primary_email_address_id,
  );
  const fullName = [user.first_name, user.last_name]
    .map((part) => part?.trim())
    .filter(Boolean)
    .join(" ");

  return {
    externalUserId: user.id,
    email: primary?.email_address ?? null,
    emailVerified: primary?.verification?.status === "verified",
    displayName: fullName || stringOrNull(user.username),
    locale: stringOrNull(user.locale) ?? stringOrNull(user.unsafe_metadata?.locale),
    timezone: stringOrNull(user.timezone) ?? stringOrNull(user.unsafe_metadata?.timezone),
  };
}

/**
 * Reasons that say nothing about the token: Clerk's keys couldn't be loaded (network, Clerk down)
 * or the app's own key settings are wrong. Every other verification error is the token's fault.
 */
const UNAVAILABLE_REASONS = new Set<string>([
  TokenVerificationErrorReason.RemoteJWKFailedToLoad,
  TokenVerificationErrorReason.RemoteJWKInvalid,
  TokenVerificationErrorReason.InvalidSecretKey,
  TokenVerificationErrorReason.JWKFailedToResolve,
  TokenVerificationErrorReason.LocalJWKMissing,
]);

const VERIFICATION_REASONS = new Set<string>(Object.values(TokenVerificationErrorReason));

/**
 * True when a failed token check is the token's fault (expired, bad signature, foreign `azp`,
 * malformed …); false when the check itself couldn't run, which must not sign anybody out.
 */
export function isRejectedToken(error: unknown): boolean {
  // Recognized by its reason, not `instanceof`: the CommonJS build of `@clerk/backend` bundles
  // its own copy of `TokenVerificationError` per entry point, so the class check fails there.
  const reason = error instanceof Error ? (error as { reason?: unknown }).reason : undefined;

  return (
    typeof reason === "string" && VERIFICATION_REASONS.has(reason) && !UNAVAILABLE_REASONS.has(reason)
  );
}

function isNotFound(error: unknown): boolean {
  return isClerkAPIResponseError(error) && error.status === 404;
}

/**
 * Clerk as identity provider. Session tokens are verified locally (with `CLERK_JWT_KEY`, else
 * against the instance's cached JWKS); only loading, locking and deleting an account and sign-in
 * tokens call Clerk's API.
 */
export class ClerkIdentityPort implements IdentityPort {
  private readonly client: ClerkClient;

  constructor(
    private readonly options: {
      secretKey: string;
      jwtKey?: string | undefined;
      authorizedParties: string[];
    },
  ) {
    this.client = createClerkClient({ secretKey: options.secretKey });
  }

  async verifyToken(token: string): Promise<ExternalIdentity | null> {
    if (!token) {
      return null;
    }

    try {
      const payload = await verifyToken(token, {
        secretKey: this.options.secretKey,
        ...(this.options.jwtKey ? { jwtKey: this.options.jwtKey } : {}),
        authorizedParties: this.options.authorizedParties,
      });

      // A pending session still has tasks to finish at Clerk (e.g. choosing a password).
      if (payload.sts === "pending" || !payload.sub || !payload.sid) {
        return null;
      }

      return {
        externalUserId: payload.sub,
        sessionId: payload.sid,
        expiresAt: typeof payload.exp === "number" ? new Date(payload.exp * 1000) : null,
      };
    } catch (error) {
      if (isRejectedToken(error)) {
        // An invalid, expired or foreign token is no identity; routes that need one answer 401
        // and the caller logs `security.tokenRejected`.
        return null;
      }

      // Clerk's keys couldn't be loaded: answering 401 would send every user to the sign-in page.
      throw new ServiceUnavailableError("Identity provider not reachable", undefined, {
        cause: error,
      });
    }
  }

  async loadUser(externalUserId: string): Promise<ExternalUser | null> {
    try {
      const user = await this.client.users.getUser(externalUserId);

      return user.raw ? toExternalUser(user.raw) : null;
    } catch (error) {
      if (isNotFound(error)) {
        return null;
      }

      throw new ServiceUnavailableError("Identity provider not reachable", undefined, {
        cause: error,
      });
    }
  }

  async lockUser(externalUserId: string): Promise<void> {
    // Banning ends the account's sessions and keeps it from signing in until it is lifted.
    await this.call(() => this.client.users.banUser(externalUserId), externalUserId);
  }

  async unlockUser(externalUserId: string): Promise<void> {
    await this.call(() => this.client.users.unbanUser(externalUserId), externalUserId);
  }

  async deleteUser(externalUserId: string): Promise<void> {
    await this.call(() => this.client.users.deleteUser(externalUserId), externalUserId);
  }

  async createSignInToken(externalUserId: string, expiresInSeconds: number): Promise<string> {
    try {
      const created = await this.client.signInTokens.createSignInToken({ userId: externalUserId, expiresInSeconds });

      return created.token;
    } catch (error) {
      throw new ServiceUnavailableError("Identity provider not reachable", undefined, {
        cause: error,
      });
    }
  }

  private async call(run: () => Promise<unknown>, externalUserId: string): Promise<void> {
    try {
      await run();
    } catch (error) {
      if (isNotFound(error)) {
        // Already gone at Clerk; there is nothing left to lock.
        warnFallback(error, "Clerk account not found", { externalUserId });
        return;
      }

      throw new ServiceUnavailableError("Identity provider not reachable", undefined, {
        cause: error,
      });
    }
  }
}

function splitList(value: string | undefined): string[] {
  return (value ?? "")
    .split(",")
    .map((entry) => entry.trim())
    .filter(Boolean);
}

/**
 * Clerk from the environment, for the API and the realtime gateway; undefined without a secret
 * key (then nobody is signed in, named at start by `warnMissingIntegrations`).
 */
export function createClerkIdentityPort(env: AppEnv): ClerkIdentityPort | undefined {
  if (!env.CLERK_SECRET_KEY) {
    return undefined;
  }

  return new ClerkIdentityPort({
    secretKey: env.CLERK_SECRET_KEY,
    jwtKey: env.CLERK_JWT_KEY,
    authorizedParties: splitList(env.CLERK_AUTHORIZED_PARTIES ?? env.FRONTEND_ORIGIN),
  });
}
