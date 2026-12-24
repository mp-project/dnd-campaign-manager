import { eq } from "drizzle-orm";

import { createDrizzleDb, createPgPool } from "#core/db/pool";
import { userSettings, users } from "#core/db/schema";
import type { SystemRole } from "#core/permissions/roles";
import { TERMS_VERSION } from "#core/legal/terms";
import { buildTestApp } from "#test/helpers/buildTestApp";

const TEST_DB_URL =
  process.env.TEST_DATABASE_URL ??
  "postgres://postgres:postgres@127.0.0.1:5321/dnd_campaign_manager_test";

type SeedUserInput = {
  id: string;
  email: string;
  displayName: string;
  systemRole: SystemRole;
  status?: "ACTIVE" | "LOCKED" | "DISABLED";
  emailVerifiedAt?: Date | null;
};

describe("users HTTP routes", () => {
  const pool = createPgPool(TEST_DB_URL);
  const db = createDrizzleDb(pool);
  const { app, injectAs } = buildTestApp();

  async function seedUser(input: SeedUserInput) {
    await db.insert(users).values({
      id: input.id,
      email: input.email,
      displayName: input.displayName,
      systemRole: input.systemRole,
      status: input.status ?? "ACTIVE",
      emailVerifiedAt: input.emailVerifiedAt ?? null,
    });
  }

  afterAll(async () => {
    await app.close();
    await pool.end();
  });

  it("returns 401 for unauthenticated me requests", async () => {
    const response = await app.inject({
      method: "GET",
      url: "/api/v1/me",
    });

    expect(response.statusCode).toBe(401);
  });

  it("returns profile and creates default settings on first read", async () => {
    const userId = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";

    await seedUser({
      id: userId,
      email: "player@example.test",
      displayName: "Player One",
      systemRole: "USER",
    });

    const response = await injectAs(
      { actorId: userId, systemRole: "USER" },
      {
        method: "GET",
        url: "/api/v1/me",
      },
    );

    expect(response.statusCode).toBe(200);
    expect(response.json()).toMatchObject({
      id: userId,
      email: "player@example.test",
      emailVerificationRequiredCode: "EMAIL_NOT_VERIFIED",
      settings: {
        locale: "de",
        timezone: "UTC",
        reducedMotion: false,
        fontScale: 100,
        sidebarCollapsed: false,
        seasonalDecor: true,
      },
    });

    const settingsRows = await db
      .select()
      .from(userSettings)
      .where(eq(userSettings.userId, userId));

    expect(settingsRows).toHaveLength(1);
  });

  it("changes the appearance settings and refuses a font scale outside its steps", async () => {
    const userId = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";

    await seedUser({ id: userId, email: "settings@example.test", displayName: "Settings", systemRole: "USER" });

    const changed = await injectAs(
      { actorId: userId, systemRole: "USER" },
      { method: "PATCH", url: "/api/v1/me/settings", payload: { fontScale: 115, sidebarCollapsed: true, seasonalDecor: false } },
    );

    expect(changed.statusCode).toBe(200);
    expect(changed.json().settings).toMatchObject({ fontScale: 115, sidebarCollapsed: true, seasonalDecor: false, locale: "de" });

    for (const fontScale of [85, 130, 112]) {
      const refused = await injectAs(
        { actorId: userId, systemRole: "USER" },
        { method: "PATCH", url: "/api/v1/me/settings", payload: { fontScale } },
      );

      expect(refused.statusCode).toBe(400);
    }

    const removed = await injectAs(
      { actorId: userId, systemRole: "USER" },
      { method: "PATCH", url: "/api/v1/me/settings", payload: { theme: "DARK" } },
    );

    expect(removed.statusCode).toBe(400);
  });

  it("notes agreement to the current terms of use once and refuses an older version", async () => {
    const userId = "dddddddd-dddd-4ddd-8ddd-dddddddddddd";
    const actor = { actorId: userId, systemRole: "USER" as const };

    await seedUser({ id: userId, email: "terms@example.test", displayName: "Terms", systemRole: "USER" });

    const before = await injectAs(actor, { method: "GET", url: "/api/v1/me" });
    expect(before.json().terms).toEqual({ current: TERMS_VERSION, acceptedVersion: null, acceptedAt: null });

    const outdated = await injectAs(actor, { method: "POST", url: "/api/v1/me/terms-acceptance", payload: { version: "2000-01-01" } });
    expect(outdated.statusCode).toBe(409);
    expect(outdated.json()).toMatchObject({ error: { details: { reason: "termsOutdated" } } });

    const accepted = await injectAs(actor, { method: "POST", url: "/api/v1/me/terms-acceptance", payload: { version: TERMS_VERSION } });
    expect(accepted.statusCode).toBe(200);
    const first = accepted.json().terms;
    expect(first).toMatchObject({ current: TERMS_VERSION, acceptedVersion: TERMS_VERSION });
    expect(first.acceptedAt).toEqual(expect.any(String));

    const again = await injectAs(actor, { method: "POST", url: "/api/v1/me/terms-acceptance", payload: { version: TERMS_VERSION } });
    expect(again.json().terms).toEqual(first);
  });

  it("notes the first close of the test-phase note and keeps that time", async () => {
    const userId = "eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee";
    const actor = { actorId: userId, systemRole: "USER" as const };

    await seedUser({ id: userId, email: "beta@example.test", displayName: "Beta", systemRole: "USER" });

    const before = await injectAs(actor, { method: "GET", url: "/api/v1/me" });
    expect(before.json().betaNoticeSeenAt).toBeNull();

    const seen = await injectAs(actor, { method: "POST", url: "/api/v1/me/beta-notice" });
    expect(seen.statusCode).toBe(200);
    const first = seen.json().betaNoticeSeenAt;
    expect(first).toEqual(expect.any(String));

    const again = await injectAs(actor, { method: "POST", url: "/api/v1/me/beta-notice" });
    expect(again.json().betaNoticeSeenAt).toBe(first);
  });

  it("does not change the email through the profile patch", async () => {
    const userId = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";

    await seedUser({
      id: userId,
      email: "old@example.test",
      displayName: "Player Two",
      systemRole: "USER",
      emailVerifiedAt: new Date(),
    });

    const response = await injectAs(
      { actorId: userId, systemRole: "USER" },
      {
        method: "PATCH",
        url: "/api/v1/me",
        payload: {
          email: "New.Email@Example.Test",
        },
      },
    );

    expect(response.statusCode).toBe(400);

    const rows = await db.select().from(users).where(eq(users.id, userId));
    expect(rows[0]?.email).toBe("old@example.test");
    expect(rows[0]?.emailVerifiedAt).not.toBeNull();
  });
});
