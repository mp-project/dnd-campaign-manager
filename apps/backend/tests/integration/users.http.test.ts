import { eq } from "drizzle-orm";

import { createDrizzleDb, createPgPool } from "#core/db/pool";
import { userSettings, users } from "#core/db/schema";
import type { SystemRole } from "#core/permissions/roles";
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
      { method: "PATCH", url: "/api/v1/me/settings", payload: { fontScale: 115, sidebarCollapsed: true } },
    );

    expect(changed.statusCode).toBe(200);
    expect(changed.json().settings).toMatchObject({ fontScale: 115, sidebarCollapsed: true, locale: "de" });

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

  it("allows users to read player accounts but not elevated users", async () => {
    const userId = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";
    const adminUserId = "99999999-9999-4999-8999-999999999999";

    await seedUser({
      id: userId,
      email: "viewer@example.test",
      displayName: "Viewer",
      systemRole: "USER",
    });

    await seedUser({
      id: adminUserId,
      email: "admin.viewer@example.test",
      displayName: "Admin Viewer",
      systemRole: "ADMIN",
    });

    const response = await injectAs(
      { actorId: userId, systemRole: "USER" },
      {
        method: "GET",
        url: "/api/v1/users?search=Viewer",
      },
    );

    expect(response.statusCode).toBe(200);
    const listBody = response.json();
    expect(listBody.data).toHaveLength(1);
    expect(
      listBody.data.every(
        (item: { userTag: string; displayName: string; id?: string; email?: string; systemRole?: string }) =>
          /^.+#[0-9]{6}$/.test(item.userTag) &&
          typeof item.displayName === "string" &&
          item.id === undefined &&
          item.email === undefined &&
          item.systemRole === undefined,
      ),
    ).toBe(true);

    const playerGet = await injectAs(
      { actorId: userId, systemRole: "USER" },
      {
        method: "GET",
        url: `/api/v1/users/${userId}`,
      },
    );

    expect(playerGet.statusCode).toBe(200);
    expect(playerGet.json()).toMatchObject({
      displayName: "Viewer",
    });
    expect(playerGet.json().userTag).toMatch(/^.+#[0-9]{6}$/);
    expect(playerGet.json().id).toBeUndefined();
    expect(playerGet.json().email).toBeUndefined();
    expect(playerGet.json().systemRole).toBeUndefined();
    expect(playerGet.json().status).toBeUndefined();

    const adminGetHidden = await injectAs(
      { actorId: userId, systemRole: "USER" },
      {
        method: "GET",
        url: `/api/v1/users/${adminUserId}`,
      },
    );

    expect(adminGetHidden.statusCode).toBe(404);
  });

  it("enforces admin/super-admin management boundaries and self-demotion guard", async () => {
    const superAdmin = "11111111-1111-4111-8111-111111111111";
    const adminA = "dddddddd-dddd-4ddd-8ddd-dddddddddddd";
    const adminB = "eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee";
    const managedUser = "ffffffff-ffff-4fff-8fff-ffffffffffff";
    const systemUser = "00000000-0000-4000-8000-000000000001";

    await seedUser({
      id: superAdmin,
      email: "super.admin@example.test",
      displayName: "Super Admin",
      systemRole: "ADMIN",
    });
    await seedUser({
      id: adminA,
      email: "admin.a@example.test",
      displayName: "Admin A",
      systemRole: "ADMIN",
    });
    await seedUser({
      id: adminB,
      email: "admin.b@example.test",
      displayName: "Admin B",
      systemRole: "ADMIN",
    });
    await seedUser({
      id: managedUser,
      email: "user@example.test",
      displayName: "Managed User",
      systemRole: "USER",
    });
    await seedUser({
      id: systemUser,
      email: "system@local.invalid",
      displayName: "SYSTEM",
      systemRole: "SYSTEM",
    });

    const listResponse = await injectAs(
      { actorId: adminA, systemRole: "ADMIN" },
      {
        method: "GET",
        url: "/api/v1/users?limit=20",
      },
    );

    expect(listResponse.statusCode).toBe(200);
    expect(listResponse.json().data.length).toBeGreaterThanOrEqual(3);

    const managedRows = await db
      .select()
      .from(users)
      .where(eq(users.id, managedUser));
    const managedVersion = managedRows[0]?.version ?? 1;

    const updateResponse = await injectAs(
      { actorId: adminA, systemRole: "ADMIN" },
      {
        method: "PATCH",
        url: `/api/v1/users/${managedUser}`,
        payload: {
          expectedVersion: managedVersion,
          status: "LOCKED",
        },
      },
    );

    expect(updateResponse.statusCode).toBe(200);
    expect(updateResponse.json().status).toBe("LOCKED");

    const promoteByAdmin = await injectAs(
      { actorId: adminA, systemRole: "ADMIN" },
      {
        method: "PATCH",
        url: `/api/v1/users/${managedUser}`,
        payload: {
          expectedVersion: updateResponse.json().version,
          systemRole: "ADMIN",
        },
      },
    );

    expect(promoteByAdmin.statusCode).toBe(403);

    const disableAdminB = await injectAs(
      { actorId: adminA, systemRole: "ADMIN" },
      {
        method: "DELETE",
        url: `/api/v1/users/${adminB}`,
      },
    );

    expect(disableAdminB.statusCode).toBe(403);

    const superAdminDisablesAdminB = await injectAs(
      { actorId: superAdmin, systemRole: "SYSTEM_MAINTAINER" },
      {
        method: "DELETE",
        url: `/api/v1/users/${adminB}`,
      },
    );

    expect(superAdminDisablesAdminB.statusCode).toBe(204);

    const superAdminSelfDemotion = await injectAs(
      { actorId: superAdmin, systemRole: "SYSTEM_MAINTAINER" },
      {
        method: "PATCH",
        url: `/api/v1/users/${superAdmin}`,
        payload: {
          expectedVersion: 1,
          systemRole: "USER",
        },
      },
    );

    expect(superAdminSelfDemotion.statusCode).toBe(409);

    const superAdminTouchesSystem = await injectAs(
      { actorId: superAdmin, systemRole: "SYSTEM_MAINTAINER" },
      {
        method: "PATCH",
        url: `/api/v1/users/${systemUser}`,
        payload: {
          expectedVersion: 1,
          status: "LOCKED",
        },
      },
    );

    expect(superAdminTouchesSystem.statusCode).toBe(403);

    const superAdminDeletesSystem = await injectAs(
      { actorId: superAdmin, systemRole: "SYSTEM_MAINTAINER" },
      {
        method: "DELETE",
        url: `/api/v1/users/${systemUser}`,
      },
    );

    expect(superAdminDeletesSystem.statusCode).toBe(403);

    const adminSelfDemotion = await injectAs(
      { actorId: adminA, systemRole: "ADMIN" },
      {
        method: "PATCH",
        url: `/api/v1/users/${adminA}`,
        payload: {
          expectedVersion: 1,
          systemRole: "USER",
        },
      },
    );

    expect(adminSelfDemotion.statusCode).toBe(409);
  });

  it("keeps the last active system maintainer: neither disabling nor deleting the own account", async () => {
    const maintainer = "12121212-1212-4121-8121-121212121212";

    await seedUser({
      id: maintainer,
      email: "maintainer@example.test",
      displayName: "Maintainer",
      systemRole: "SYSTEM_MAINTAINER",
    });

    const actor = { actorId: maintainer, systemRole: "SYSTEM_MAINTAINER" } as const;
    const [row] = await db.select().from(users).where(eq(users.id, maintainer));
    const disabled = await injectAs(actor, {
      method: "PATCH",
      url: `/api/v1/users/${maintainer}`,
      payload: { expectedVersion: row?.version ?? 1, status: "DISABLED" },
    });
    const deleted = await injectAs(actor, { method: "DELETE", url: `/api/v1/users/${maintainer}` });

    expect(disabled.statusCode).toBe(409);
    expect(deleted.statusCode).toBe(409);
    expect((await db.select().from(users).where(eq(users.id, maintainer)))[0]?.status).toBe("ACTIVE");
  });

  it("BE-01: lists only active accounts, and only for a search, to everybody but system admins", async () => {
    const searcher = "a1a1a1a1-a1a1-4a1a-8a1a-a1a1a1a1a1a1";
    const locked = "b2b2b2b2-b2b2-4b2b-8b2b-b2b2b2b2b2b2";
    const disabled = "c3c3c3c3-c3c3-4c3c-8c3c-c3c3c3c3c3c3";
    const admin = "d4d4d4d4-d4d4-4d4d-8d4d-d4d4d4d4d4d4";

    await seedUser({ id: searcher, email: "seeker@example.test", displayName: "Wandering Seeker", systemRole: "USER" });
    await seedUser({ id: locked, email: "locked@example.test", displayName: "Wandering Locked", systemRole: "USER", status: "LOCKED" });
    await seedUser({ id: disabled, email: "gone@example.test", displayName: "Wandering Gone", systemRole: "USER", status: "DISABLED" });
    await seedUser({ id: admin, email: "keeper@example.test", displayName: "Keeper", systemRole: "ADMIN" });

    const get = (actorId: string, systemRole: SystemRole, url: string) =>
      injectAs({ actorId, systemRole }, { method: "GET", url });
    const names = (response: { json: () => { data: Array<{ displayName: string }> } }) =>
      response.json().data.map((user) => user.displayName).sort();

    const withoutSearch = await get(searcher, "USER", "/api/v1/users?limit=100");
    expect(withoutSearch.statusCode).toBe(200);
    expect(withoutSearch.json()).toMatchObject({ data: [], pageInfo: { total: 0 } });

    const oneCharacter = await get(searcher, "USER", "/api/v1/users?search=W");
    expect(oneCharacter.json()).toMatchObject({ data: [], pageInfo: { total: 0 } });

    const search = await get(searcher, "USER", "/api/v1/users?search=Wandering");
    expect(names(search)).toEqual(["Wandering Seeker"]);
    expect(search.json().pageInfo.total).toBe(1);

    for (const status of ["DISABLED", "LOCKED"]) {
      const byStatus = await get(searcher, "USER", `/api/v1/users?search=Wandering&status=${status}`);
      expect(byStatus.statusCode).toBe(200);
      expect(names(byStatus)).toEqual(["Wandering Seeker"]);
    }

    for (const hidden of [locked, disabled]) {
      expect((await get(searcher, "USER", `/api/v1/users/${hidden}`)).statusCode).toBe(404);
    }

    const asAdmin = await get(admin, "ADMIN", "/api/v1/users?search=Wandering&status=DISABLED");
    expect(names(asAdmin)).toEqual(["Wandering Gone"]);
    expect((await get(admin, "ADMIN", `/api/v1/users/${disabled}`)).statusCode).toBe(200);
  });

  it("F-06: searches email addresses only for system admins and matches wildcards literally", async () => {
    const searcher = "dddddddd-dddd-4ddd-8ddd-dddddddddddd";
    const target = "eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee";
    const admin = "ffffffff-ffff-4fff-8fff-ffffffffffff";

    await seedUser({ id: searcher, email: "searcher@example.test", displayName: "Searcher", systemRole: "USER" });
    await seedUser({ id: target, email: "ceo@secret-corp.test", displayName: "Quiet Bard", systemRole: "USER" });
    await seedUser({ id: admin, email: "root@example.test", displayName: "Root", systemRole: "ADMIN" });

    const search = (actorId: string, systemRole: SystemRole, term: string) =>
      injectAs(
        { actorId, systemRole },
        { method: "GET", url: `/api/v1/users?limit=20&search=${encodeURIComponent(term)}` },
      );

    const byEmail = await search(searcher, "USER", "ceo@secret-corp.test");
    expect(byEmail.statusCode).toBe(200);
    expect(byEmail.json().data).toHaveLength(0);

    const byName = await search(searcher, "USER", "Quiet");
    expect(byName.json().data).toEqual([expect.objectContaining({ displayName: "Quiet Bard" })]);

    const wildcard = await search(searcher, "USER", "%");
    expect(wildcard.json().data).toHaveLength(0);

    const asAdmin = await search(admin, "ADMIN", "secret-corp");
    expect(asAdmin.json().data).toEqual([expect.objectContaining({ id: target })]);
  });
});
