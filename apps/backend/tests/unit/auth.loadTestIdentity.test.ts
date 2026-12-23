import type { ExternalIdentity, IdentityPort } from "#core/auth/identity";
import { LoadTestIdentityPort } from "#src/modules/auth/service/LoadTestIdentityPort";

const SECRET = "a-local-load-test-secret-of-32-chars-or-more";

function provider(): IdentityPort & { verified: string[]; loaded: string[]; locked: string[] } {
  const port = {
    verified: [] as string[],
    loaded: [] as string[],
    locked: [] as string[],
    verifyToken: async (token: string): Promise<ExternalIdentity | null> => {
      port.verified.push(token);
      return token === "clerk-token" ? { externalUserId: "user_clerk", sessionId: "sess_clerk", expiresAt: null } : null;
    },
    loadUser: async (externalUserId: string) => {
      port.loaded.push(externalUserId);
      return null;
    },
    lockUser: async (externalUserId: string) => {
      port.locked.push(externalUserId);
    },
    unlockUser: async () => undefined,
    createSignInToken: async (externalUserId: string) => `token:${externalUserId}`,
    deleteUser: async () => undefined,
  };
  return port;
}

describe("load-test identity", () => {
  it("signs in synthetic accounts with the secret", async () => {
    const port = new LoadTestIdentityPort(SECRET, provider());

    await expect(port.verifyToken(`load-test:${SECRET}:42`)).resolves.toEqual({
      externalUserId: "load_test_42",
      sessionId: "load_test_session_42",
      expiresAt: null,
    });
    await expect(port.loadUser("load_test_42")).resolves.toMatchObject({
      email: "load-test-42@example.com",
      emailVerified: true,
      displayName: "Lasttest 42",
    });
  });

  it("refuses a wrong secret and numbers outside the range", async () => {
    const port = new LoadTestIdentityPort(SECRET, provider());

    await expect(port.verifyToken("load-test:wrong:1")).resolves.toBeNull();
    await expect(port.verifyToken(`load-test:${SECRET}:0`)).resolves.toBeNull();
    await expect(port.verifyToken(`load-test:${SECRET}:50001`)).resolves.toBeNull();
    await expect(port.verifyToken(`load-test:${SECRET}:1.5`)).resolves.toBeNull();
    await expect(port.verifyToken(`load-test:${SECRET}`)).resolves.toBeNull();
  });

  it("passes every other token and account to the real provider", async () => {
    const clerk = provider();
    const port = new LoadTestIdentityPort(SECRET, clerk);

    await expect(port.verifyToken("clerk-token")).resolves.toMatchObject({ externalUserId: "user_clerk" });
    await port.loadUser("user_clerk");
    await port.lockUser("user_clerk");
    await port.lockUser("load_test_3");

    expect(clerk.verified).toEqual(["clerk-token"]);
    expect(clerk.loaded).toEqual(["user_clerk"]);
    expect(clerk.locked).toEqual(["user_clerk"]);
    await expect(port.createSignInToken("user_clerk", 600)).resolves.toBe("token:user_clerk");
    await expect(port.createSignInToken("load_test_3", 600)).rejects.toMatchObject({ statusCode: 503 });
  });

  it("works without a real provider", async () => {
    const port = new LoadTestIdentityPort(SECRET, undefined);

    await expect(port.verifyToken("clerk-token")).resolves.toBeNull();
    await expect(port.loadUser("user_clerk")).resolves.toBeNull();
  });
});

describe("LOAD_TEST_IDENTITY_SECRET at start", () => {
  const saved = { ...process.env };

  afterEach(() => {
    process.env = { ...saved };
  });

  async function parse(env: Record<string, string>): Promise<unknown> {
    process.env = { ...saved, ...env };
    let result: unknown;
    await jest.isolateModulesAsync(async () => {
      const { getEnv } = await import("#core/env");
      try {
        result = getEnv();
      } catch (error) {
        result = error;
      }
    });
    return result;
  }

  it("is accepted in development", async () => {
    await expect(parse({ NODE_ENV: "development", LOAD_TEST_IDENTITY_SECRET: SECRET })).resolves.toMatchObject({
      LOAD_TEST_IDENTITY_SECRET: SECRET,
    });
  });

  it.each(["test", "stage", "production"])("is refused with NODE_ENV=%s", async (nodeEnv) => {
    const result = await parse({ NODE_ENV: nodeEnv, STORAGE_DRIVER: "s3", LOAD_TEST_IDENTITY_SECRET: SECRET });
    expect(String(result)).toContain("only allowed with NODE_ENV=development");
  });

  it("is refused when short", async () => {
    const result = await parse({ NODE_ENV: "development", LOAD_TEST_IDENTITY_SECRET: "short" });
    expect(String(result)).toContain("at least 32 characters");
  });
});
