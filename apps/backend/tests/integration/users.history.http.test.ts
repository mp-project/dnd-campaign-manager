import { asc, eq } from "drizzle-orm";

import { createDrizzleDb, createPgPool } from "#core/db/pool";
import { entityChangeEvents, entityChangeFields, users } from "#core/db/schema";
import { accountChanges } from "#test/helpers/accountChanges";
import { buildTestApp, type TestActor } from "#test/helpers/buildTestApp";

const TEST_DB_URL =
  process.env.TEST_DATABASE_URL ??
  "postgres://postgres:postgres@127.0.0.1:5321/dnd_campaign_manager_test";

const ID = {
  admin: "a0000000-0000-4000-8000-000000000004",
  maintainer: "a0000000-0000-4000-8000-000000000006",
  target: "a0000000-0000-4000-8000-000000000002",
} as const;

const ADMIN: TestActor = { actorId: ID.admin, systemRole: "ADMIN" };
const MAINTAINER: TestActor = { actorId: ID.maintainer, systemRole: "SYSTEM_MAINTAINER" };
const TARGET: TestActor = { actorId: ID.target, systemRole: "USER" };

/**
 * What the users history records when the admin website changes an account. The rules of those
 * changes and the history view live in the admin website; this app shows the history to nobody.
 */
describe("users history", () => {
  const pool = createPgPool(TEST_DB_URL);
  const db = createDrizzleDb(pool);
  const { app, injectAs } = buildTestApp();
  const accounts = accountChanges(app);

  beforeAll(async () => {
    await app.ready();
  });

  beforeEach(async () => {
    await db.insert(users).values([
      { id: ID.admin, systemRole: "ADMIN" as const },
      { id: ID.maintainer, systemRole: "SYSTEM_MAINTAINER" as const },
      { id: ID.target, systemRole: "USER" as const },
    ].map((user) => ({
      ...user,
      email: `${user.id}@example.test`,
      displayName: "Original Name",
      status: "ACTIVE" as const,
      emailVerifiedAt: new Date(),
    })));
  });

  afterAll(async () => {
    await app.close();
    await pool.end();
  });

  const entries = () =>
    db
      .select({
        action: entityChangeEvents.action,
        actorId: entityChangeEvents.actorId,
        version: entityChangeFields.entityVersion,
        field: entityChangeFields.field,
        kind: entityChangeFields.kind,
        value: entityChangeFields.newValue,
        isBaseline: entityChangeFields.isBaseline,
      })
      .from(entityChangeFields)
      .innerJoin(entityChangeEvents, eq(entityChangeEvents.id, entityChangeFields.eventId))
      .where(eq(entityChangeFields.entityId, ID.target))
      .orderBy(asc(entityChangeFields.entityVersion), asc(entityChangeFields.field));

  it("records who changed which rights, with the old state as first version", async () => {
    await accounts.change(ADMIN, ID.target, { status: "LOCKED" });

    const items = await entries();

    expect(items.find((item) => item.version === 2)).toMatchObject({
      action: "user.update",
      field: "status",
      value: "LOCKED",
      actorId: ID.admin,
    });
    expect(items.filter((item) => item.isBaseline).map((item) => [item.field, item.value])).toEqual([
      ["deletionRequestedAt", null],
      ["lockedUntil", null],
      ["lockGround", null],
      ["lockReason", null],
      ["lockReported", null],
      ["retainReason", null],
      ["retainUntil", null],
      ["status", "ACTIVE"],
      ["systemRole", "USER"],
    ]);
  });

  it("only records that a name changed, not the value, and leaves address and login out", async () => {
    await accounts.change(ADMIN, ID.target, { displayName: "Secret Identity" });

    const raw = JSON.stringify(await entries());

    expect(raw).toContain('"field":"displayName"');
    expect(raw).not.toContain("Secret Identity");
    expect(raw).not.toContain("Original Name");
    expect(raw).not.toContain(`${ID.target}@example.test`);
    expect((await entries()).map((item) => item.field)).not.toEqual(
      expect.arrayContaining(["clerkUserId", "email", "lastLoginAt"]),
    );
  });

  it("records disabling as its own action", async () => {
    await accounts.change(ADMIN, ID.target, { status: "DISABLED" });

    expect((await entries()).find((item) => item.version === 2)).toMatchObject({
      action: "user.disable",
      field: "status",
      value: "DISABLED",
    });
  });

  it("does not record changes to the own profile", async () => {
    const response = await injectAs(TARGET, {
      method: "PATCH",
      url: "/api/v1/me",
      payload: { displayName: "Self Service" },
    });

    expect(response.statusCode).toBe(200);
    expect(await entries()).toEqual([]);
  });

  it("shows, undoes and restores nothing in this app, not even for the highest role", async () => {
    await accounts.change(MAINTAINER, ID.target, { systemRole: "ADMIN" });

    const [roleChange] = await db
      .select({ id: entityChangeEvents.id })
      .from(entityChangeEvents)
      .where(eq(entityChangeEvents.entityId, ID.target));

    for (const actor of [ADMIN, MAINTAINER, TARGET]) {
      expect(
        (await injectAs(actor, { method: "GET", url: `/api/v1/history/user/${ID.target}` })).statusCode,
      ).toBe(404);
      expect(
        (
          await injectAs(actor, {
            method: "POST",
            url: `/api/v1/history/events/${roleChange!.id}/revert`,
            payload: {},
          })
        ).statusCode,
      ).toBe(404);
      expect(
        (
          await injectAs(actor, {
            method: "POST",
            url: `/api/v1/history/user/${ID.target}/versions/1/restore`,
            payload: {},
          })
        ).statusCode,
      ).toBe(404);
    }

    const [row] = await db.select().from(users).where(eq(users.id, ID.target));

    expect(row).toMatchObject({ systemRole: "ADMIN", version: 2 });
  });
});
