import { and, eq, sql } from "drizzle-orm";

import { createDrizzleDb, createPgPool } from "#core/db/pool";
import {
  accountSignIns,
  assetLinks,
  assets,
  assetTags,
  campaignInvitations,
  campaignMemberships,
  campaigns,
  entityChangeEvents,
  feedbackReports,
  itemInstanceKnowledge,
  itemInstances,
  marketplacePackages,
  marketplaceReports,
  notes,
  notifications,
  subscriptions,
  userSettings,
  users,
} from "#core/db/schema";
import { InMemoryStorage } from "#core/storage/inMemoryStorage";
import { appContainerOf } from "#src/app";
import { buildTestApp, type TestActor } from "#test/helpers/buildTestApp";
import { FULL_CAMPAIGN_IDS as ID, seedFullCampaign } from "#test/helpers/fullCampaign";

const TEST_DB_URL =
  process.env.TEST_DATABASE_URL ??
  "postgres://postgres:postgres@127.0.0.1:5321/dnd_campaign_manager_test";

const DAY_MS = 24 * 60 * 60 * 1000;
const PLAYER: TestActor = { actorId: ID.player, systemRole: "USER" };
const PLAYER_NOTE_ASSET = "d0000000-0000-4000-8000-0000000000a1";
const PLAYER_NOTE = "f0000000-0000-4000-8000-0000000000a1";
const CARRIED_INSTANCE = "f0000000-0000-4000-8000-0000000000a2";

/**
 * Columns that may still name a deleted account after its content went: the anonymous row itself,
 * its sign-ins and own history (90 days), its ended membership, and who wrote what in other
 * campaigns' history and rows (`created_by`, `updated_by`, `actor_id`), which only names the
 * anonymous row.
 */
const KEPT_AFTER_ERASURE = new Set([
  "users.id",
  "account_sign_ins.user_id",
  "campaign_memberships.user_id",
  "campaign_memberships.revoked_by",
  "entity_change_events.actor_id",
  "entity_change_events.entity_id",
]);
const authorship = (column: string) => /\.(created_by|updated_by)$/.test(column);

describe("deleting an account", () => {
  const pool = createPgPool(TEST_DB_URL);
  const db = createDrizzleDb(pool);
  const storage = new InMemoryStorage();
  let session: ReturnType<typeof buildTestApp>;
  const unlinkedDevices: string[] = [];

  const runDeletion = (now: Date) => {
    const task = appContainerOf(session.app).schedules.list().find((entry) => entry.name === "accounts.deletion");

    if (!task) throw new Error("accounts.deletion is not registered");
    return task.run(now);
  };

  /** Every uuid column of every table holding the id, as `table.column`. */
  async function columnsNaming(accountId: string): Promise<string[]> {
    const columns = await db.execute<{ table_name: string; column_name: string }>(sql`
      select table_name, column_name from information_schema.columns
      where table_schema = 'public' and data_type = 'uuid'
      order by table_name, column_name
    `);
    const found: string[] = [];

    for (const { table_name: table, column_name: column } of columns.rows) {
      const result = await db.execute<{ count: number }>(
        sql`select count(*)::int as count from ${sql.identifier(table)} where ${sql.identifier(column)} = ${accountId}`,
      );

      if (result.rows[0]!.count > 0) found.push(`${table}.${column}`);
    }

    return found;
  }

  const requestDeletion = (actor: TestActor, confirmName: string) =>
    session.injectAs(actor, { method: "POST", url: "/api/v1/me/deletion", payload: { confirmName } });

  const accountOf = async (id: string) => (await db.select().from(users).where(eq(users.id, id)))[0];

  beforeAll(async () => {
    session = buildTestApp({
      publicPorts: {
        storagePort: storage,
        pushPort: {
          enabled: true,
          async send() {},
          tokenFor: (userId) => `beams-token-for-${userId}`,
          deleteUser: async (userId) => {
            unlinkedDevices.push(userId);
          },
        },
      },
    });
    await session.app.ready();
  });

  beforeEach(async () => {
    storage.clear();
    unlinkedDevices.length = 0;
    session.identity.calls.length = 0;
    await seedFullCampaign(db);
    await db.update(users).set({ displayName: "Mira Falkenstein", clerkUserId: "user_player" }).where(eq(users.id, ID.player));
    await db.update(users).set({ clerkUserId: "user_gm" }).where(eq(users.id, ID.gm));

    // What the player has besides the shared seed: a note of their own, an item their character
    // carries, a link and a tag on the character, what they know of an item, letters, settings, a
    // plan, a report, a package, a sign-in and an invitation to another campaign.
    await db.insert(assets).values({
      id: PLAYER_NOTE_ASSET,
      title: "Tagebuch",
      slug: "tagebuch",
      scope: "CAMPAIGN",
      origin: "CUSTOM",
      campaignId: ID.campaign,
      assetType: "NOTE",
      status: "ACTIVE",
      createdBy: ID.player,
    });
    await db.insert(notes).values({ id: PLAYER_NOTE, campaignId: ID.campaign, assetId: PLAYER_NOTE_ASSET, content: "Geheim", createdBy: ID.player });
    await db.insert(itemInstances).values({
      id: CARRIED_INSTANCE,
      campaignId: ID.campaign,
      itemAssetId: ID.itemAsset,
      ownerType: "ACTOR",
      ownerAssetId: ID.characterAsset,
    });
    await db.insert(itemInstanceKnowledge).values({
      campaignId: ID.campaign,
      instanceId: ID.itemInstance,
      userId: ID.player,
      knowledgeLevel: "IDENTIFIED",
    });
    await db.insert(assetLinks).values({
      campaignId: ID.campaign,
      sourceAssetId: ID.asset,
      targetAssetId: ID.characterAsset,
      relationType: "RELATED_TO",
    });
    await db.insert(assetTags).values({ campaignId: ID.campaign, assetId: ID.characterAsset, tagId: ID.tag });
    await db.insert(notifications).values({
      userId: ID.player,
      kind: "ADMIN_MESSAGE",
      messageKey: "notifications.letters.adminMessage",
      params: { subject: "Hallo", body: "Text" },
      sourceEventId: PLAYER_NOTE,
    });
    await db.insert(userSettings).values({ userId: ID.player });
    await db.insert(subscriptions).values({ userId: ID.player, plan: "PLUS", source: "MANUAL" });
    await db.insert(feedbackReports).values({
      userId: ID.player,
      kind: "BUG",
      message: "Kaputt",
      page: "/dashboard",
      client: { release: "1", userAgent: "Test", viewport: "1x1", language: "de" },
    });
    await db.insert(marketplacePackages).values({
      kind: "CONTENT",
      authorId: ID.player,
      title: "Paket",
      summary: "Kurz",
      language: "de",
    });
    const [foreignPackage] = await db
      .insert(marketplacePackages)
      .values({ kind: "CONTENT", authorId: ID.gm, title: "Fremdes Paket", summary: "Kurz", language: "de" })
      .returning();
    await db.insert(marketplaceReports).values({
      packageId: foreignPackage!.id,
      packageTitle: "Fremdes Paket",
      reporterId: ID.player,
      reason: "SPAM",
    });
    await db.insert(accountSignIns).values({ userId: ID.player, session: "abc", signedInAt: new Date() });
    await db.insert(campaignInvitations).values({
      campaignId: ID.foreignCampaign,
      email: `${ID.player}@example.test`,
      targetUserId: ID.player,
      role: "PLAYER",
      tokenHash: "hash-player",
      expiresAt: new Date(Date.now() + DAY_MS),
      invitedBy: ID.foreignGm,
      createdBy: ID.foreignGm,
    });
  });

  afterAll(async () => {
    await session.app.close();
    await pool.end();
  });

  it("asks for the account's name and blocks it at once", async () => {
    const wrong = await requestDeletion(PLAYER, "Someone else");

    expect(wrong.statusCode).toBe(400);
    expect(wrong.json().error.details).toMatchObject({ reason: "confirmName" });
    expect((await accountOf(ID.player))?.deletionRequestedAt).toBeNull();

    expect((await requestDeletion(PLAYER, "Mira Falkenstein")).statusCode).toBe(204);

    const account = await accountOf(ID.player);

    expect(account).toMatchObject({ status: "DISABLED", deletedAt: null });
    expect(account?.deletionRequestedAt).toBeInstanceOf(Date);
  });

  it("deletes a player's content in other campaigns and leaves only the anonymous row", async () => {
    await requestDeletion(PLAYER, "Mira Falkenstein");
    await runDeletion(new Date());

    expect(await accountOf(ID.player)).toMatchObject({
      displayName: "Gelöschtes Konto",
      clerkUserId: null,
      email: `${ID.player}@example.test`,
      anonymizedAt: null,
    });
    expect((await accountOf(ID.player))?.deletedAt).toBeInstanceOf(Date);
    expect(session.identity.calls).toContainEqual({ action: "delete", externalUserId: "user_player" });
    expect(unlinkedDevices).toEqual([ID.player]);

    const remaining = (await columnsNaming(ID.player)).filter((column) => !KEPT_AFTER_ERASURE.has(column) && !authorship(column));

    expect(remaining).toEqual([]);
    expect(await db.select().from(assets).where(eq(assets.id, ID.characterAsset))).toHaveLength(0);
    expect(await db.select().from(assets).where(eq(assets.id, PLAYER_NOTE_ASSET))).toHaveLength(0);
    expect(await db.select().from(itemInstances).where(eq(itemInstances.id, CARRIED_INSTANCE))).toHaveLength(0);
    expect(await db.select().from(notes).where(eq(notes.id, ID.note))).toHaveLength(1);
    expect(await db.select({ reporterId: marketplaceReports.reporterId }).from(marketplaceReports)).toEqual([{ reporterId: null }]);
    expect(await db.select().from(campaigns).where(eq(campaigns.id, ID.campaign))).toHaveLength(1);
    expect(
      await db
        .select({ status: campaignMemberships.status })
        .from(campaignMemberships)
        .where(eq(campaignMemberships.id, ID.playerMembership)),
    ).toEqual([{ status: "REVOKED" }]);
  });

  it("deletes the game master's campaigns and tells the other members why", async () => {
    await requestDeletion({ actorId: ID.gm, systemRole: "USER" }, "User");
    await runDeletion(new Date());

    expect(await db.select().from(campaigns).where(eq(campaigns.id, ID.campaign))).toHaveLength(0);
    expect(await db.select().from(campaigns).where(eq(campaigns.id, ID.foreignCampaign))).toHaveLength(1);

    const letters = await db
      .select({ userId: notifications.userId, params: notifications.params })
      .from(notifications)
      .where(eq(notifications.kind, "CAMPAIGN_DELETED"));

    expect(letters.map((letter) => letter.userId).sort()).toEqual([ID.editor, ID.player].sort());
    expect(letters[0]?.params).toMatchObject({ deletedByName: null, reason: "accountDeleted" });
    expect(session.identity.calls).toContainEqual({ action: "delete", externalUserId: "user_gm" });
  });

  it("frees the address for a new account once the content went", async () => {
    await requestDeletion(PLAYER, "Mira Falkenstein");
    await runDeletion(new Date());

    const [fresh] = await db
      .insert(users)
      .values({ email: `${ID.player}@example.test`, displayName: "Neu", userTag: "neu#000001" })
      .returning({ id: users.id });

    expect(fresh?.id).not.toBe(ID.player);
  });

  it("keeps address, own history and sign-ins 90 days, then removes them", async () => {
    await requestDeletion(PLAYER, "Mira Falkenstein");
    await db.insert(entityChangeEvents).values({
      actionId: ID.player,
      action: "user.update",
      entityType: "user",
      entityId: ID.player,
      entityVersion: 2,
    });

    const now = new Date();

    await runDeletion(now);
    await runDeletion(new Date(now.getTime() + 89 * DAY_MS));
    expect((await accountOf(ID.player))?.anonymizedAt).toBeNull();
    expect(await db.select().from(accountSignIns).where(eq(accountSignIns.userId, ID.player))).toHaveLength(1);

    await runDeletion(new Date(now.getTime() + 91 * DAY_MS));

    const account = await accountOf(ID.player);

    expect(account?.anonymizedAt).toBeInstanceOf(Date);
    expect(account?.email).toBe(`${ID.player}@deleted.invalid`);
    expect(await db.select().from(accountSignIns).where(eq(accountSignIns.userId, ID.player))).toHaveLength(0);
    expect(
      await db
        .select()
        .from(entityChangeEvents)
        .where(and(eq(entityChangeEvents.entityType, "user"), eq(entityChangeEvents.entityId, ID.player))),
    ).toHaveLength(0);
  });

  it("waits while an administrator keeps the account's data", async () => {
    await requestDeletion(PLAYER, "Mira Falkenstein");

    const now = new Date();

    await db
      .update(users)
      .set({ retainUntil: new Date(now.getTime() + 30 * DAY_MS), retainReason: "Offene Meldung" })
      .where(eq(users.id, ID.player));
    await runDeletion(now);

    expect((await accountOf(ID.player))?.deletedAt).toBeNull();
    expect(await db.select().from(assets).where(eq(assets.id, ID.characterAsset))).toHaveLength(1);

    await runDeletion(new Date(now.getTime() + 31 * DAY_MS));

    expect((await accountOf(ID.player))?.deletedAt).toBeInstanceOf(Date);
  });
});
