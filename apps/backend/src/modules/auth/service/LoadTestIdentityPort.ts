import { createHash, timingSafeEqual } from "node:crypto";

import type { ExternalIdentity, ExternalUser, IdentityPort } from "#core/auth/identity";
import { ServiceUnavailableError } from "#core/error/http/index";

const TOKEN_PREFIX = "load-test:";
const USER_PREFIX = "load_test_";
/** Enough accounts for the target size of the load tests (10,000 sockets) with reserve. */
const MAX_ACCOUNTS = 50_000;

const digest = (value: string) => createHash("sha256").update(value).digest();

/**
 * Local load tests only (`LOAD_TEST_IDENTITY_SECRET`, refused outside NODE_ENV=development): the
 * token `load-test:<secret>:<n>` signs in as synthetic account n (provider id `load_test_<n>`,
 * a verified address under `example.com`), so a test signs in thousands of accounts without Clerk.
 * The app creates each account on its first request, like any new identity. Every other token and
 * account goes to the real provider (Clerk), so people still sign in as usual.
 */
export class LoadTestIdentityPort implements IdentityPort {
  private readonly secret: Buffer;

  constructor(
    secret: string,
    private readonly provider: IdentityPort | undefined,
  ) {
    this.secret = digest(secret);
  }

  async verifyToken(token: string): Promise<ExternalIdentity | null> {
    if (!token.startsWith(TOKEN_PREFIX)) {
      return this.provider ? this.provider.verifyToken(token) : null;
    }

    const rest = token.slice(TOKEN_PREFIX.length);
    const separator = rest.lastIndexOf(":");
    const number = Number(rest.slice(separator + 1));

    if (separator < 0 || !timingSafeEqual(digest(rest.slice(0, separator)), this.secret)) {
      return null;
    }

    if (!Number.isInteger(number) || number < 1 || number > MAX_ACCOUNTS) {
      return null;
    }

    return { externalUserId: `${USER_PREFIX}${number}`, sessionId: `${USER_PREFIX}session_${number}`, expiresAt: null };
  }

  async loadUser(externalUserId: string): Promise<ExternalUser | null> {
    if (!externalUserId.startsWith(USER_PREFIX)) {
      return this.provider ? this.provider.loadUser(externalUserId) : null;
    }

    const number = externalUserId.slice(USER_PREFIX.length);

    return {
      externalUserId,
      email: `load-test-${number}@example.com`,
      emailVerified: true,
      displayName: `Lasttest ${number}`,
      locale: "de",
      timezone: "Europe/Berlin",
    };
  }

  async lockUser(externalUserId: string): Promise<void> {
    if (!externalUserId.startsWith(USER_PREFIX)) await this.provider?.lockUser(externalUserId);
  }

  async unlockUser(externalUserId: string): Promise<void> {
    if (!externalUserId.startsWith(USER_PREFIX)) await this.provider?.unlockUser(externalUserId);
  }

  async deleteUser(externalUserId: string): Promise<void> {
    if (!externalUserId.startsWith(USER_PREFIX)) await this.provider?.deleteUser(externalUserId);
  }

  /** Synthetic accounts sign in by their token only; the rest goes to the provider. */
  async createSignInToken(externalUserId: string, expiresInSeconds: number): Promise<string> {
    if (externalUserId.startsWith(USER_PREFIX) || !this.provider) {
      throw new ServiceUnavailableError("No sign-in tokens for this account");
    }

    return this.provider.createSignInToken(externalUserId, expiresInSeconds);
  }
}
