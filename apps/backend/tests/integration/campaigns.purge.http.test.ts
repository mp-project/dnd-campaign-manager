import { Readable } from "node:stream";

import { eq, sql } from "drizzle-orm";

import { createDrizzleDb, createPgPool } from "#core/db/pool";
import {
  assetRulesets,
  assetTags,
  campaignInvitations,
  campaignRuntimeState,
  contentShareRecipients,
  contentShares,
  eventOutbox,
  mediaUploads,
  mediaVariants,
  notifications,
} from "#core/db/schema";
import type { EmailMessage } from "#core/email/port";
import type { DomainEvent } from "#core/events/DomainEvent";
import type { PushMessage } from "#core/push/index";
import { InMemoryStorage } from "#core/storage/inMemoryStorage";
import { appContainerOf } from "#src/app";
import { buildTestApp, type TestActor } from "#test/helpers/buildTestApp";
import { FULL_CAMPAIGN_IDS as ID, seedFullCampaign } from "#test/helpers/fullCampaign";

const TEST_DB_URL =
  process.env.TEST_DATABASE_URL ??
  "postgres://postgres:postgres@127.0.0.1:5321/dnd_campaign_manager_test";

const GM: TestActor = { actorId: ID.gm, systemRole: "USER" };
const EDITOR: TestActor = { actorId: ID.editor, systemRole: "USER" };
const PLAYER: TestActor = { actorId: ID.player, systemRole: "USER" };
const ADMIN: TestActor = { actorId: ID.admin, systemRole: "ADMIN" };

const purgeUrl = (campaignId: string) => `/api/v1/campaigns/${campaignId}/purge`;
const FILE_KEY = `media/${ID.campaign}/${ID.media}.pdf`;
const VARIANT_KEY = `variants/${ID.campaign}/${ID.media}-thumbnail.webp`;
const FOREIGN_KEY = `media/${ID.foreignCampaign}/kept.pdf`;

describe("deleting a campaign for good", () => {
  const pool = createPgPool(TEST_DB_URL);
  const db = createDrizzleDb(pool);
  const storage = new InMemoryStorage();
  let session: ReturnType<typeof buildTestApp>;
  const sent: EmailMessage[] = [];
  const pushed: Array<{ userId: string } & PushMessage> = [];

  /** What the worker does: every recorded event to each of its durable handlers. */
  async function runDurableHandlers(): Promise<void> {
    const bus = appContainerOf(session.app).ports.eventBus;
    const rows = await db.select().from(eventOutbox);

    for (const row of rows) {
      const event: DomainEvent = {
        id: row.eventId,
        name: row.name,
        occurredAt: row.occurredAt,
        campaignId: row.campaignId,
        actorId: row.actorId,
        payload: row.payload,
      };

      for (const handler of bus.durableHandlersFor(row.name)) {
        await bus.handleDurable(event, handler);
      }
    }
  }

  /** Rows per table that carry the campaign's id, for every table that has the column. */
  async function rowsOfCampaign(campaignId: string): Promise<Record<string, number>> {
    const tables = await db.execute<{ table_name: string }>(sql`
      select table_name from information_schema.columns
      where table_schema = 'public' and column_name = 'campaign_id'
      order by table_name
    `);
    const counts: Record<string, number> = {};

    for (const { table_name: table } of tables.rows) {
      const result = await db.execute<{ count: number }>(
        sql`select count(*)::int as count from ${sql.identifier(table)} where campaign_id = ${campaignId}`,
      );

      counts[table] = result.rows[0]!.count;
    }

    const own = await db.execute<{ count: number }>(
      sql`select count(*)::int as count from campaigns where id = ${campaignId}`,
    );

    counts.campaigns = own.rows[0]!.count;

    return counts;
  }

  const nonEmpty = (counts: Record<string, number>) =>
    Object.fromEntries(Object.entries(counts).filter(([, count]) => count > 0));

  beforeAll(async () => {
    session = buildTestApp({
      publicPorts: {
        storagePort: storage,
        emailPort: {
          async send(message) {
            sent.push(message);
          },
        },
        pushPort: {
          enabled: true,
          async send(userId, message) {
            pushed.push({ userId, ...message });
          },
          tokenFor: (userId) => `beams-token-for-${userId}`,
          deleteUser: async () => undefined,
        },
      },
    });
    await session.app.ready();
  });

  beforeEach(async () => {
    storage.clear();
    sent.length = 0;
    pushed.length = 0;
    await seedFullCampaign(db);

    // What the shared seed leaves out: tags on assets, rulesets, invitations, shares, letters,
    // uploads, variants, open events, runtime state.
    await db.insert(assetTags).values({ campaignId: ID.campaign, assetId: ID.asset, tagId: ID.tag });
    await db.insert(assetRulesets).values({ assetId: ID.asset, rulesetId: ID.ruleset });
    await db.insert(campaignInvitations).values({
      campaignId: ID.campaign,
      email: "guest@example.test",
      role: "PLAYER",
      tokenHash: "hash",
      expiresAt: new Date(Date.now() + 86_400_000),
      invitedBy: ID.gm,
      createdBy: ID.gm,
    });
    const [share] = await db
      .insert(contentShares)
      .values({ campaignId: ID.campaign, assetId: ID.noteAsset, audience: "SELECTED_PLAYERS", createdBy: ID.gm })
      .returning({ id: contentShares.id });
    await db.insert(contentShareRecipients).values({
      contentShareId: share!.id,
      campaignMembershipId: ID.playerMembership,
      createdBy: ID.gm,
    });
    await db.insert(notifications).values({
      userId: ID.player,
      campaignId: ID.campaign,
      kind: "CAMPAIGN_INVITATION",
      messageKey: "letters.invitation",
      sourceEventId: "70000000-0000-4000-8000-000000000001",
    });
    await db.insert(mediaVariants).values({
      mediaId: ID.media,
      kind: "THUMBNAIL",
      storageKey: VARIANT_KEY,
      mimeType: "image/webp",
    });
    const uploadId = await storage.createMultipartUpload(`tmp/${ID.campaign}/upload.pdf`, "application/pdf");
    await db.insert(mediaUploads).values({
      campaignId: ID.campaign,
      storageKey: `tmp/${ID.campaign}/upload.pdf`,
      storageUploadId: uploadId,
      originalName: "upload.pdf",
      mimeType: "application/pdf",
      sizeBytes: 4,
      partSizeBytes: 8 * 1024 * 1024,
      expiresAt: new Date(Date.now() + 86_400_000),
    });
    await db.insert(eventOutbox).values({
      eventId: "70000000-0000-4000-8000-000000000002",
      name: "notes.note.created",
      campaignId: ID.campaign,
      occurredAt: new Date(),
      payload: {},
    });
    await db.insert(campaignRuntimeState).values({ campaignId: ID.campaign, stateKey: "clock" });

    for (const key of [FILE_KEY, VARIANT_KEY, FOREIGN_KEY]) {
      await storage.put({ key, stream: Readable.from(Buffer.from("data")), contentType: "application/pdf" });
    }

    // A change through the app, so the campaign has history entries.
    const campaign = await session.injectAs(GM, { method: "GET", url: `/api/v1/campaigns/${ID.campaign}` });
    const renamed = await session.injectAs(GM, {
      method: "PATCH",
      url: `/api/v1/campaigns/${ID.campaign}`,
      payload: { name: "Shadows of Elaria", expectedVersion: campaign.json().version },
    });

    expect(renamed.statusCode).toBe(200);
  });

  afterAll(async () => {
    await session.app.close();
    await pool.end();
  });

  it("removes every row of the campaign, its history and its files, and nothing else", async () => {
    const foreignBefore = await rowsOfCampaign(ID.foreignCampaign);
    const before = nonEmpty(await rowsOfCampaign(ID.campaign));

    // The fixture really covers the modules (a forgotten table would hide here otherwise).
    expect(Object.keys(before).length).toBeGreaterThanOrEqual(25);
    expect(before.entity_change_events).toBeGreaterThan(0);

    const response = await session.injectAs(GM, {
      method: "POST",
      url: purgeUrl(ID.campaign),
      payload: { confirmName: "Shadows of Elaria" },
    });

    expect(response.statusCode).toBe(204);
    // Only the letters to the former members remain, without the campaign.
    expect(nonEmpty(await rowsOfCampaign(ID.campaign))).toEqual({ event_outbox: 1 });
    expect(await rowsOfCampaign(ID.foreignCampaign)).toEqual(foreignBefore);
    expect(await storage.exists(FILE_KEY)).toBe(false);
    expect(await storage.exists(VARIANT_KEY)).toBe(false);
    expect(await storage.exists(FOREIGN_KEY)).toBe(true);
    expect(storage.countOpenUploads()).toBe(0);

    const horizons = await db.execute<{ count: number }>(sql`
      select count(*)::int as count from entity_history_horizons where entity_id = ${ID.campaign}
    `);

    expect(horizons.rows[0]!.count).toBe(0);

    const gone = await session.injectAs(GM, { method: "GET", url: `/api/v1/campaigns/${ID.campaign}` });

    expect(gone.statusCode).toBe(404);
  });

  it("refuses a name that is not the campaign's and deletes nothing", async () => {
    const before = await rowsOfCampaign(ID.campaign);
    const response = await session.injectAs(GM, {
      method: "POST",
      url: purgeUrl(ID.campaign),
      payload: { confirmName: "Campaign" },
    });

    expect(response.statusCode).toBe(400);
    expect(response.json().error.details).toEqual({ reason: "confirmName" });
    expect(await rowsOfCampaign(ID.campaign)).toEqual(before);
  });

  it("is only for the game master and system admins", async () => {
    for (const actor of [PLAYER, EDITOR]) {
      const response = await session.injectAs(actor, {
        method: "POST",
        url: purgeUrl(ID.campaign),
        payload: { confirmName: "Shadows of Elaria" },
      });

      expect(response.statusCode).toBe(404);
    }

    const byAdmin = await session.injectAs(ADMIN, {
      method: "POST",
      url: purgeUrl(ID.campaign),
      payload: { confirmName: "Shadows of Elaria" },
    });

    expect(byAdmin.statusCode).toBe(204);
  });

  it("works for archived campaigns as well", async () => {
    const archived = await session.injectAs(GM, { method: "DELETE", url: `/api/v1/campaigns/${ID.campaign}` });

    expect(archived.statusCode).toBe(204);

    const response = await session.injectAs(GM, {
      method: "POST",
      url: purgeUrl(ID.campaign),
      payload: { confirmName: "Shadows of Elaria" },
    });

    expect(response.statusCode).toBe(204);
    expect(nonEmpty(await rowsOfCampaign(ID.campaign))).toEqual({ event_outbox: 1 });
  });

  it("writes every other member a letter and pushes and mails it as each chose", async () => {
    const choice = await session.injectAs(EDITOR, {
      method: "PATCH",
      url: "/api/v1/me/settings",
      payload: {
        notificationChannels: {
          campaignInvitation: { email: true, push: true },
          campaignDeleted: { email: false, push: false },
        },
      },
    });

    expect(choice.statusCode).toBe(200);

    const response = await session.injectAs(GM, {
      method: "POST",
      url: purgeUrl(ID.campaign),
      payload: { confirmName: "Shadows of Elaria" },
    });

    expect(response.statusCode).toBe(204);

    const letters = await db
      .select()
      .from(notifications)
      .where(eq(notifications.kind, "CAMPAIGN_DELETED"));

    // Player and editor; not the game master who deleted it, not the former member.
    expect(letters.map((letter) => letter.userId).sort()).toEqual([ID.editor, ID.player].sort());
    expect(letters[0]).toMatchObject({
      campaignId: null,
      messageKey: "notifications.letters.campaignDeleted",
      params: { campaignName: "Shadows of Elaria", deletedByName: "User" },
    });
    expect(sent).toEqual([]);

    await runDurableHandlers();

    expect(sent.map((message) => message.to)).toEqual([`${ID.player}@example.test`]);
    expect(sent[0]).toMatchObject({ purpose: "campaigns.deleted", subject: "Die Kampagne „Shadows of Elaria“ wurde gelöscht" });
    expect(pushed.map((message) => message.userId)).toEqual([ID.player]);

    // A repeated job (retry after a failure, a relay after a crash) sends nothing twice.
    await runDurableHandlers();

    expect(sent).toHaveLength(1);
    expect(pushed).toHaveLength(1);

    const playerLetters = await session.injectAs(PLAYER, { method: "GET", url: "/api/v1/me/notifications" });

    expect(playerLetters.json().data).toEqual([
      expect.objectContaining({ kind: "CAMPAIGN_DELETED", params: expect.objectContaining({ campaignName: "Shadows of Elaria" }) }),
    ]);
  });
});
