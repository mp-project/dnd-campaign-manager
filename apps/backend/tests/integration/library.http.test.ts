import { createDrizzleDb, createPgPool } from "#core/db/pool";
import { eventOutbox, rulesets, users } from "#core/db/schema";
import type { DomainEvent } from "#core/events/DomainEvent";
import { appContainerOf } from "#src/app";
import { buildTestApp, type TestActor } from "#test/helpers/buildTestApp";

const TEST_DB_URL =
  process.env.TEST_DATABASE_URL ??
  "postgres://postgres:postgres@127.0.0.1:5321/dnd_campaign_manager_test";

const ID = {
  ruleset2014: "10000000-0000-4000-8000-000000002014",
  ruleset2024: "10000000-0000-4000-8000-000000002024",
  owner: "a0000000-0000-4000-8000-000000000001",
  other: "a0000000-0000-4000-8000-000000000002",
  admin: "a0000000-0000-4000-8000-000000000007",
} as const;

const OWNER: TestActor = { actorId: ID.owner, systemRole: "USER" };
const OTHER: TestActor = { actorId: ID.other, systemRole: "USER" };
const ADMIN: TestActor = { actorId: ID.admin, systemRole: "ADMIN" };

const ROPE = { name: "Seil", category: "ADVENTURING_GEAR", weight: 5 };

type Library = { id: string; slug: string; rulesetId: string };

describe("library", () => {
  const pool = createPgPool(TEST_DB_URL);
  const db = createDrizzleDb(pool);
  let session: ReturnType<typeof buildTestApp>;

  const inject = (as: TestActor, method: "GET" | "POST" | "PATCH", url: string, payload?: unknown) =>
    session.injectAs(as, { method, url: `/api/v1${url}`, ...(payload === undefined ? {} : { payload: payload as object }) });

  /** What the worker does: every recorded event to each of its durable handlers. */
  async function runDurableHandlers(): Promise<void> {
    const bus = appContainerOf(session.app).ports.eventBus;

    for (;;) {
      const rows = await db.select().from(eventOutbox);

      if (rows.length === 0) return;
      await db.delete(eventOutbox);
      for (const row of rows) {
        const event: DomainEvent = {
          id: row.eventId,
          name: row.name,
          occurredAt: row.occurredAt,
          campaignId: row.campaignId,
          actorId: row.actorId,
          payload: row.payload,
        };

        for (const handler of bus.durableHandlersFor(row.name)) await bus.handleDurable(event, handler);
      }
    }
  }

  /** Confirms a checked import and lets the worker write it. */
  async function confirmImport(campaignId: string, importId: string): Promise<void> {
    await runDurableHandlers();
    const confirmed = await inject(OWNER, "POST", `/campaigns/${campaignId}/imports/${importId}/confirm`, { strategy: "OVERWRITE", actions: {} });
    expect(confirmed.statusCode).toBe(202);
    await runDurableHandlers();
    expect((await inject(OWNER, "GET", `/campaigns/${campaignId}/imports/${importId}`)).json()).toMatchObject({ status: "DONE" });
  }

  const itemNames = async (campaignId: string) =>
    (await inject(OWNER, "GET", `/campaigns/${campaignId}/catalog/items`)).json<{ data: { name: string }[] }>().data.map((item) => item.name).sort();

  async function openLibrary(actor: TestActor = OWNER): Promise<Library> {
    const response = await inject(actor, "POST", "/me/library");
    expect([200, 201]).toContain(response.statusCode);
    return response.json<Library>();
  }

  beforeAll(async () => {
    session = buildTestApp();
    await session.app.ready();
  });

  beforeEach(async () => {
    await db.insert(rulesets).values(
      [
        { id: ID.ruleset2014, code: "DND_2014", name: "D&D 2014", editionYear: 2014 },
        { id: ID.ruleset2024, code: "DND_2024", name: "D&D 2024", editionYear: 2024 },
      ].map((ruleset) => ({ ...ruleset, status: "ACTIVE" as const, sourceReference: {}, licenseCode: "TEST" })),
    );
    await db.insert(users).values(
      [ID.owner, ID.other, ID.admin].map((id) => ({
        id,
        email: `${id}@example.test`,
        displayName: "User",
        systemRole: id === ID.admin ? ("ADMIN" as const) : ("USER" as const),
        status: "ACTIVE" as const,
        emailVerifiedAt: new Date(),
      })),
    );
  });

  afterAll(async () => {
    await session.app.close();
    await pool.end();
  });

  it("is set up once on first use with the newest ruleset as default", async () => {
    expect((await inject(OWNER, "GET", "/me/library")).json()).toEqual({ library: null });

    const first = await inject(OWNER, "POST", "/me/library");
    expect(first.statusCode).toBe(201);
    const library = first.json<Library>();
    expect(library.rulesetId).toBe(ID.ruleset2024);

    const again = await inject(OWNER, "POST", "/me/library");
    expect(again.statusCode).toBe(200);
    expect(again.json()).toEqual(library);
    expect((await inject(OWNER, "GET", "/me/library")).json()).toEqual({ library });
  });

  it("is in no campaign list or plan limit and takes no members", async () => {
    const library = await openLibrary();

    const created = await inject(OWNER, "POST", "/campaigns", { name: "Erste Kampagne", rulesetId: ID.ruleset2014, officialContent: false });
    expect(created.statusCode).toBe(201);

    const listed = await inject(OWNER, "GET", "/campaigns");
    expect(listed.json<{ data: { id: string }[] }>().data.map((campaign) => campaign.id)).not.toContain(library.id);

    const own = await inject(OWNER, "GET", `/campaigns/${library.id}`);
    expect(own.statusCode).toBe(200);
    expect(own.json()).toMatchObject({ kind: "LIBRARY", readOnly: null });

    const invited = await inject(OWNER, "POST", `/campaigns/${library.id}/invitations`, { userTag: "nobody#000001", role: "PLAYER" });
    expect(invited.statusCode).toBe(409);
    expect(invited.json()).toMatchObject({ error: { details: { reason: "library" } } });
  });

  it("is only the owner's and the administrators'", async () => {
    const library = await openLibrary();
    const item = await inject(OWNER, "POST", `/campaigns/${library.id}/items`, ROPE);
    expect(item.statusCode).toBe(201);

    expect((await inject(OTHER, "GET", `/campaigns/${library.id}`)).statusCode).toBe(404);
    expect((await inject(OTHER, "GET", `/campaigns/${library.id}/items`)).statusCode).toBe(404);
    expect((await inject(OTHER, "POST", `/campaigns/${library.id}/items`, ROPE)).statusCode).toBe(404);

    const read = await inject(ADMIN, "GET", `/campaigns/${library.id}/catalog/items/${item.json<{ id: string }>().id}`);
    expect(read.statusCode).toBe(200);
  });

  it("lets content name its own rulesets or none", async () => {
    const library = await openLibrary();

    const neutral = await inject(OWNER, "POST", `/campaigns/${library.id}/items`, ROPE);
    expect(neutral.json()).toMatchObject({ rulesetPolicy: "NEUTRAL", rulesetIds: [] });

    const both = await inject(OWNER, "POST", `/campaigns/${library.id}/items`, {
      ...ROPE,
      name: "Altes Seil",
      rulesetPolicy: "RESTRICTED",
      rulesetIds: [ID.ruleset2014, ID.ruleset2024],
    });
    expect(both.statusCode).toBe(201);
    expect(both.json()).toMatchObject({ rulesetPolicy: "RESTRICTED", rulesetIds: [ID.ruleset2014, ID.ruleset2024].sort() });

    const defaulted = await inject(OWNER, "POST", `/campaigns/${library.id}/items`, { ...ROPE, name: "Neues Seil", rulesetPolicy: "RESTRICTED" });
    expect(defaulted.json()).toMatchObject({ rulesetIds: [ID.ruleset2024] });

    const { id, version, assetVersion } = defaulted.json<{ id: string; version: number; assetVersion: number }>();
    const changed = await inject(OWNER, "PATCH", `/campaigns/${library.id}/items/${id}`, {
      expectedVersion: version,
      expectedAssetVersion: assetVersion,
      rulesetIds: [ID.ruleset2014],
    });
    expect(changed.statusCode).toBe(200);
    expect(changed.json()).toMatchObject({ rulesetIds: [ID.ruleset2014] });
  });

  it("keeps campaign content on the campaign's ruleset", async () => {
    const campaign = (await inject(OWNER, "POST", "/campaigns", { name: "Kampagne", rulesetId: ID.ruleset2014, officialContent: false })).json<{ id: string }>();

    const refused = await inject(OWNER, "POST", `/campaigns/${campaign.id}/items`, {
      ...ROPE,
      rulesetPolicy: "RESTRICTED",
      rulesetIds: [ID.ruleset2024],
    });
    expect(refused.statusCode).toBe(400);
  });

  it("copies library content into a campaign and offers its later changes", async () => {
    const library = await openLibrary();
    const campaign = (await inject(OWNER, "POST", "/campaigns", { name: "Kampagne", rulesetId: ID.ruleset2024, officialContent: false })).json<{ id: string }>();
    const rope = (await inject(OWNER, "POST", `/campaigns/${library.id}/items`, ROPE)).json<{ id: string; assetId: string; version: number; assetVersion: number }>();
    const old = (
      await inject(OWNER, "POST", `/campaigns/${library.id}/items`, { ...ROPE, name: "Altes Seil", rulesetPolicy: "RESTRICTED", rulesetIds: [ID.ruleset2014] })
    ).json<{ assetId: string }>();

    const mismatch = await inject(OWNER, "POST", `/campaigns/${campaign.id}/marketplace/library-copies`, { assetIds: [old.assetId] });
    expect(mismatch.statusCode).toBe(409);
    expect(mismatch.json()).toMatchObject({ error: { details: { reason: "rulesetMismatch", assetIds: [old.assetId] } } });
    expect((await inject(OTHER, "POST", `/campaigns/${campaign.id}/marketplace/library-copies`, { assetIds: [rope.assetId] })).statusCode).toBe(404);

    const preparing = await inject(OWNER, "POST", `/campaigns/${campaign.id}/marketplace/library-copies`, { assetIds: [rope.assetId] });
    expect(preparing.statusCode).toBe(200);
    expect(preparing.json()).toMatchObject({ status: "PREPARING", import: null });
    await runDurableHandlers();

    const started = await inject(OWNER, "POST", `/campaigns/${campaign.id}/marketplace/library-copies`, { assetIds: [rope.assetId] });
    const copy = started.json<{ status: string; packageId: string; import: { id: string; contentType: string } }>();
    expect(copy).toMatchObject({ status: "STARTED", packageId: preparing.json<{ packageId: string }>().packageId, import: { contentType: "package" } });
    await confirmImport(campaign.id, copy.import.id);
    expect(await itemNames(campaign.id)).toEqual(["Seil"]);

    const installs = async () =>
      (await inject(OWNER, "GET", `/campaigns/${campaign.id}/content-updates`)).json<{ data: { source: { id: string; library: boolean }; libraryChanged: boolean }[] }>().data;
    expect(await installs()).toEqual([expect.objectContaining({ source: expect.objectContaining({ id: copy.packageId, library: true }), libraryChanged: false })]);

    const renamed = await inject(OWNER, "PATCH", `/campaigns/${library.id}/items/${rope.id}`, {
      expectedVersion: rope.version,
      expectedAssetVersion: rope.assetVersion,
      name: "Langes Seil",
    });
    expect(renamed.statusCode).toBe(200);
    expect((await installs())[0]?.libraryChanged).toBe(true);

    const again = await inject(OWNER, "POST", `/campaigns/${campaign.id}/marketplace/library-copies`, { packageId: copy.packageId });
    expect(again.json()).toMatchObject({ status: "PREPARING", packageId: copy.packageId });
    await runDurableHandlers();
    const update = (await inject(OWNER, "POST", `/campaigns/${campaign.id}/marketplace/library-copies`, { packageId: copy.packageId })).json<{
      status: string;
      import: { id: string; contentType: string };
    }>();
    expect(update).toMatchObject({ status: "STARTED", import: { contentType: "update" } });
    await confirmImport(campaign.id, update.import.id);
    expect(await itemNames(campaign.id)).toEqual(["Langes Seil"]);
    expect((await installs())[0]?.libraryChanged).toBe(false);
    // Builds and imports two package files: more than the default five seconds under full load.
  }, 30_000);

  it("saves campaign content into the library on the campaign's ruleset", async () => {
    const library = await openLibrary();
    const campaign = (await inject(OWNER, "POST", "/campaigns", { name: "Kampagne", rulesetId: ID.ruleset2014, officialContent: false })).json<{ id: string }>();
    const torch = (await inject(OWNER, "POST", `/campaigns/${campaign.id}/items`, { ...ROPE, name: "Fackel" })).json<{ assetId: string }>();

    expect((await inject(OTHER, "POST", `/campaigns/${campaign.id}/marketplace/library-saves`, { assetIds: [torch.assetId] })).statusCode).toBe(404);
    const saved = await inject(OWNER, "POST", `/campaigns/${campaign.id}/marketplace/library-saves`, { assetIds: [torch.assetId] });
    expect(saved.statusCode).toBe(202);
    const started = saved.json<{ id: string; campaignId: string }>();
    expect(started.campaignId).toBe(library.id);
    await confirmImport(library.id, started.id);

    const items = (await inject(OWNER, "GET", `/campaigns/${library.id}/catalog/items`)).json<{ data: { name: string; rulesetIds: string[] }[] }>().data;
    expect(items).toEqual([expect.objectContaining({ name: "Fackel", rulesetIds: [ID.ruleset2014] })]);
  }, 30_000);
});
