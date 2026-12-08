import type { IdentityPort } from "#core/auth/identity";
import type { AppEnv } from "#core/env";
import { createClerkIdentityPort } from "#src/modules/auth/service/ClerkIdentityPort";
import { LoadTestIdentityPort } from "#src/modules/auth/service/LoadTestIdentityPort";

/**
 * The identity provider of the API and the realtime gateway: Clerk, with the local load-test
 * accounts in front of it when `LOAD_TEST_IDENTITY_SECRET` is set (development only, checked at
 * start). Undefined when neither is configured: then nobody is signed in.
 */
export function createIdentityPortFromEnv(
  env: AppEnv,
  logger: { warn(fields: object, message: string): void },
): IdentityPort | undefined {
  const clerk = createClerkIdentityPort(env);

  if (!env.LOAD_TEST_IDENTITY_SECRET) {
    return clerk;
  }

  logger.warn({ integration: "load-test-identity" }, "Load-test accounts can sign in (LOAD_TEST_IDENTITY_SECRET is set)");

  return new LoadTestIdentityPort(env.LOAD_TEST_IDENTITY_SECRET, clerk);
}
