import { eq, sql } from "drizzle-orm";

import { SUPPORT_EDIT_HEADER } from "#core/campaign/supportView";
import { createDrizzleDb, createPgPool } from "#core/db/pool";
import { campaignMemberships, campaigns, campaignSupportAccesses, entityChangeEvents, rulesets, users } from "#core/db/schema";
import { buildTestApp, type TestActor } from "#test/helpers/buildTestApp";
import { AdminChangeListener, type AdminChange } from "#core/events/adminChanges";
import { createLogger } from "#core/log/logger";
import { captureLogs } from "#test/helpers/logCapture";
import { givePlan } from "#test/helpers/plans";

const TEST_DB_URL =
  process.env.TEST_DATABASE_URL ??
  "postgres://postgres:postgres@127.0.0.1:5321/dnd_campaign_manager_test";

const ID = {
  ruleset: "10000000-0000-4000-8000-000000002025",
  gm: "a0000000-0000-4000-8000-000000000011",
  admin: "a0000000-0000-4000-8000-000000000012",
  memberAdmin: "a0000000-0000-4000-8000-000000000013",
  campaign: "c0000000-0000-4000-8000-00000000001a",
  workbench: "c0000000-0000-4000-8000-00000000001b",
} as const;

const GM: TestActor = { actorId: ID.gm, systemRole: "USER" };
const ADMIN: TestActor = { actorId: ID.admin, systemRole: "ADMIN" };
const MEMBER_ADMIN: TestActor = { actorId: ID.memberAdmin, systemRole: "ADMIN" };

/** Read-only: the support view as the app opens it, nothing unlocked. */
const READING = { [SUPPORT_EDIT_HEADER]: "" };
const UNLOCKED = { [SUPPORT_EDIT_HEADER]: ID.campaign };

describe("administrators' support view of campaigns", () => {
  const pool = createPgPool(TEST_DB_URL);
  const db = createDrizzleDb(pool);
  const logs = captureLogs();
  const { app, injectAs } = buildTestApp({ logger: logs.logger });

  beforeEach(async () => {
    logs.clear();
    await db.insert(rulesets).values({
      id: ID.ruleset,
      code: "DND_5E_IT_SUPPORT",
      name: "Ruleset",
      status: "ACTIVE",
      editionYear: 2024,
      sourceReference: {},
      licenseCode: "TEST",
    });
    await db.insert(users).values(
      [ID.gm, ID.admin, ID.memberAdmin].map((id) => ({
        id,
        email: `${id}@example.test`,
        displayName: "Test",
        systemRole: id === ID.gm ? ("USER" as const) : ("ADMIN" as const),
        status: "ACTIVE" as const,
        emailVerifiedAt: new Date(),
      })),
    );
    await db.insert(campaigns).values([
      { id: ID.campaign, ownerUserId: ID.gm, rulesetId: ID.ruleset, name: "Test Nordmark", slug: "test-nordmark", createdBy: ID.gm },
      { id: ID.workbench, ownerUserId: ID.gm, rulesetId: ID.ruleset, name: "Test Werkbank", slug: "test-werkbank", kind: "WORKBENCH", createdBy: ID.gm },
    ]);
    // Owns a workbench too, beyond Free's one active campaign.
    await givePlan(db, ID.gm, "PRO");
    await db.insert(campaignMemberships).values([
      { campaignId: ID.campaign, userId: ID.gm, role: "EDITOR", createdBy: ID.gm },
      { campaignId: ID.campaign, userId: ID.memberAdmin, role: "EDITOR", createdBy: ID.gm },
    ]);
  });

  afterAll(async () => {
    await app.close();
    await pool.end();
  });

  const url = `/api/v1/campaigns/${ID.campaign}`;
  const read = (actor: TestActor, headers: Record<string, string>, campaignId: string = ID.campaign) =>
    injectAs(actor, { method: "GET", url: `/api/v1/campaigns/${campaignId}`, headers });
  const rename = (actor: TestActor, headers: Record<string, string>, name: string, expectedVersion: number) =>
    injectAs(actor, { method: "PATCH", url, headers, payload: { expectedVersion, name } });
  const accesses = () => db.select().from(campaignSupportAccesses).where(eq(campaignSupportAccesses.campaignId, ID.campaign));

  it("opens a campaign read-only for an administrator outside it and records the visit once", async () => {
    const opened = await read(ADMIN, READING);

    expect(opened.statusCode).toBe(200);
    expect(opened.json()).toMatchObject({ role: null, readOnly: "SUPPORT" });
    await read(ADMIN, READING);
    expect((await accesses()).map((row) => [row.adminId, row.editing])).toEqual([[ID.admin, false]]);
    expect(logs.find("campaign.supportOpened")[0]).toMatchObject({ campaign: { id: ID.campaign, editing: false }, security: true });

    const refused = await rename(ADMIN, READING, "Test Umbenannt", 1);
    expect(refused.statusCode).toBe(409);
    expect(refused.json().error.details).toEqual({ reason: "campaignReadOnly", readOnly: "SUPPORT" });
  });

  const marks = async () =>
    (await db.select().from(entityChangeEvents).where(eq(entityChangeEvents.campaignId, ID.campaign)))
      .filter((event) => event.action !== "history.baseline")
      .map((event) => [event.action, event.actorId, event.viaSupport]);

  it("lets the administrator change what they unlocked, records that and marks the change as support", async () => {
    expect((await read(ADMIN, UNLOCKED)).json().readOnly).toBeNull();
    expect((await rename(ADMIN, UNLOCKED, "Test Umbenannt", 1)).statusCode).toBe(200);
    expect((await accesses()).map((row) => row.editing)).toEqual([true]);
    // A member administrator's change is no support, even with the header.
    expect((await rename(MEMBER_ADMIN, UNLOCKED, "Test Wieder", 2)).statusCode).toBe(200);
    expect(await marks()).toEqual([
      ["campaign.update", ID.admin, true],
      ["campaign.update", ID.memberAdmin, false],
    ]);
  });

  it("tells the admin website whose activity changed: the actor, and the campaign changed as support", async () => {
    const changes: AdminChange[] = [];
    const listener = new AdminChangeListener(pool, createLogger({ level: "silent", pretty: false }), (change) => changes.push(change));
    listener.start();
    const until = async (done: () => Promise<boolean> | boolean) => {
      for (let tries = 0; !(await done()); tries += 1) {
        if (tries > 100) throw new Error("Timed out waiting");
        await new Promise((resolve) => setTimeout(resolve, 20));
      }
    };
    try {
      await until(async () => {
        const { rows } = await db.execute<{ listening: boolean }>(
          sql`select exists (select 1 from pg_stat_activity where datname = current_database() and query ilike 'listen admin_changes%') as listening`,
        );
        return Boolean(rows[0]?.listening);
      });
      await rename(ADMIN, UNLOCKED, "Test Umbenannt", 1);
      await rename(GM, {}, "Test Zurück", 2);
      await until(() => changes.length >= 2);
      expect(changes).toEqual([
        { resource: "account", accountIds: [ID.admin], campaignIds: [ID.campaign] },
        { resource: "account", accountIds: [ID.gm], campaignIds: [] },
      ]);
    } finally {
      await listener.close();
    }
  });

  it("keeps undoing in the history behind the unlock as well", async () => {
    await rename(GM, {}, "Test Umbenannt", 1);
    const history = await injectAs(GM, { method: "GET", url: `/api/v1/history/campaign/${ID.campaign}` });
    const eventId = (history.json().data as { eventId: string; action: string }[]).find((item) => item.action === "campaign.update")!.eventId;
    const revert = (headers: Record<string, string>) =>
      injectAs(ADMIN, { method: "POST", url: `/api/v1/history/events/${eventId}/revert`, headers, payload: {} });

    const refused = await revert(READING);
    expect(refused.statusCode).toBe(409);
    expect(refused.json().error.details.readOnly).toBe("SUPPORT");
    expect((await revert(UNLOCKED)).statusCode).toBe(200);
    expect((await marks()).filter(([action]) => action === "history.revert")).toEqual([["history.revert", ID.admin, true]]);
  });

  it("is no support view for members, the owner's own users or workbenches", async () => {
    expect((await read(MEMBER_ADMIN, READING)).json().readOnly).toBeNull();
    expect((await read(GM, READING)).json().readOnly).toBeNull();
    expect((await read(ADMIN, READING, ID.workbench)).json().readOnly).toBeNull();
    // A user can't unlock anything by sending the header.
    expect((await read(GM, UNLOCKED)).json().readOnly).toBeNull();
    expect(await accesses()).toEqual([]);
  });
});
