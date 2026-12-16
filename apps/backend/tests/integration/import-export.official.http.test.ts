import { eq } from "drizzle-orm";

import { createDrizzleDb, createPgPool } from "#core/db/pool";
import { assetOrigins, assets, campaignImports, eventOutbox, features, rulesets, users } from "#core/db/schema";
import type { DomainEvent } from "#core/events/DomainEvent";
import { appContainerOf } from "#src/app";
import { buildTestApp, type TestActor } from "#test/helpers/buildTestApp";

const TEST_DB_URL =
  process.env.TEST_DATABASE_URL ??
  "postgres://postgres:postgres@127.0.0.1:5321/dnd_campaign_manager_test";

const ID = {
  ruleset: "10000000-0000-4000-8000-000000002024",
  otherRuleset: "10000000-0000-4000-8000-000000002014",
  gm: "a0000000-0000-4000-8000-000000000001",
  admin: "a0000000-0000-4000-8000-000000000007",
} as const;

const GM: TestActor = { actorId: ID.gm, systemRole: "USER" };
const ADMIN: TestActor = { actorId: ID.admin, systemRole: "ADMIN" };

type FeatureBody = { id: string; assetId: string; code: string; name: string; scope: string; releasedToPlayers: boolean; supersedes: { targetAssetId: string }[] };

describe("the official package of a new campaign", () => {
  const pool = createPgPool(TEST_DB_URL);
  const db = createDrizzleDb(pool);
  let session: ReturnType<typeof buildTestApp>;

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

  async function createGlobal(payload: Record<string, unknown>): Promise<FeatureBody> {
    const response = await session.injectAs(ADMIN, {
      method: "POST",
      url: "/api/v1/features",
      payload: { featureType: "PASSIVE", rulesetPolicy: "RESTRICTED", rulesetIds: [ID.ruleset], ...payload },
    });

    expect(response.statusCode).toBe(201);
    return response.json<FeatureBody>();
  }

  async function createCampaign(payload: Record<string, unknown> = {}): Promise<{ id: string }> {
    const response = await session.injectAs(GM, {
      method: "POST",
      url: "/api/v1/campaigns",
      payload: { name: "Test Offiziell", rulesetId: ID.ruleset, ...payload },
    });

    expect(response.statusCode).toBe(201);
    return response.json<{ id: string }>();
  }

  async function catalog(campaignId: string): Promise<FeatureBody[]> {
    const response = await session.injectAs(GM, { method: "GET", url: `/api/v1/campaigns/${campaignId}/catalog/features` });

    expect(response.statusCode).toBe(200);
    return response.json<{ data: FeatureBody[] }>().data;
  }

  beforeAll(async () => {
    session = buildTestApp();
    await session.app.ready();
  });

  beforeEach(async () => {
    await db.insert(rulesets).values(
      [
        { id: ID.ruleset, code: "OFFICIAL_2024", editionYear: 2024 },
        { id: ID.otherRuleset, code: "OFFICIAL_2014", editionYear: 2014 },
      ].map((ruleset) => ({ ...ruleset, name: ruleset.code, status: "ACTIVE" as const, sourceReference: {}, licenseCode: "TEST" })),
    );
    await db.insert(users).values(
      [ID.gm, ID.admin].map((id) => ({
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

  it("copies the active global rule content of the ruleset into the campaign, released, with its origin", async () => {
    const base = await createGlobal({ name: "Zähigkeit", code: "toughness" });
    const better = await createGlobal({ name: "Große Zähigkeit", code: "great-toughness", supersedes: [{ targetAssetId: base.assetId, mode: "UPGRADE" }] });
    await createGlobal({ name: "Alte Regel", code: "old-rule", rulesetIds: [ID.otherRuleset] });
    await createGlobal({ name: "Entwurf", code: "draft-rule", status: "DRAFT" });

    const campaign = await createCampaign();
    const readOnly = async () =>
      (await session.injectAs(GM, { method: "GET", url: `/api/v1/campaigns/${campaign.id}` })).json<{ readOnly: string | null }>().readOnly;

    expect(await readOnly()).toBe("IMPORTING");
    await runDurableHandlers();

    const [job] = await db.select().from(campaignImports).where(eq(campaignImports.campaignId, campaign.id));

    expect(job).toMatchObject({ contentType: "official", status: "DONE" });

    const copies = await catalog(campaign.id);

    expect(copies.map((feature) => feature.code).sort()).toEqual(["great-toughness", "toughness"]);
    expect(copies.every((feature) => feature.scope === "CAMPAIGN" && feature.releasedToPlayers)).toBe(true);

    const copyOf = (code: string) => copies.find((feature) => feature.code === code) as FeatureBody;

    // References inside the package lead to the copies.
    const detail = await session.injectAs(GM, {
      method: "GET",
      url: `/api/v1/campaigns/${campaign.id}/catalog/features/${copyOf("great-toughness").id}`,
    });

    expect(detail.json<FeatureBody>().supersedes).toEqual([expect.objectContaining({ targetAssetId: copyOf("toughness").assetId })]);
    expect(await db.select({ assetId: assetOrigins.assetId, originAssetId: assetOrigins.originAssetId }).from(assetOrigins)).toEqual(
      expect.arrayContaining([
        { assetId: copyOf("toughness").assetId, originAssetId: base.assetId },
        { assetId: copyOf("great-toughness").assetId, originAssetId: better.assetId },
      ]),
    );

    expect(await readOnly()).toBeNull();
  });

  it("copies nothing when the campaign is created without official content", async () => {
    await createGlobal({ name: "Zähigkeit", code: "toughness" });

    const campaign = await createCampaign({ officialContent: false });

    expect(await db.select().from(campaignImports)).toEqual([]);
    expect(await catalog(campaign.id)).toEqual([]);
  });

  it("shows global content to administrators only, never in a campaign", async () => {
    const global = await createGlobal({ name: "Zähigkeit", code: "toughness" });
    const campaign = await createCampaign({ officialContent: false });

    expect((await session.injectAs(GM, { method: "GET", url: "/api/v1/features" })).json<{ data: unknown[] }>().data).toEqual([]);
    expect((await session.injectAs(GM, { method: "GET", url: `/api/v1/features/${global.id}` })).statusCode).toBe(404);
    expect((await session.injectAs(ADMIN, { method: "GET", url: `/api/v1/features/${global.id}` })).statusCode).toBe(200);
    expect(await catalog(campaign.id)).toEqual([]);

    // A campaign's content can't name global content either.
    const response = await session.injectAs(GM, {
      method: "POST",
      url: `/api/v1/campaigns/${campaign.id}/features`,
      payload: { name: "Mehr", featureType: "PASSIVE", supersedes: [{ targetAssetId: global.assetId, mode: "UPGRADE" }] },
    });

    expect(response.statusCode).toBe(404);
    expect(await db.select().from(features).where(eq(features.campaignId, campaign.id))).toEqual([]);
    expect((await db.select().from(assets).where(eq(assets.campaignId, campaign.id))).length).toBe(0);
  });
});
