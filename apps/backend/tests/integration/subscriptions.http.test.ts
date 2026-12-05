import { campaigns, mediaFiles, rulesets, subscriptions, users } from "#core/db/schema";
import { createDrizzleDb, createPgPool } from "#core/db/pool";
import type { InvalidateMessage } from "#core/realtime/messages";
import type { RealtimeBroker } from "#core/realtime/index";
import { appContainerOf } from "#src/app";
import {
  SUBSCRIPTIONS_MODULE_DEPENDENCIES,
  type SubscriptionsModuleDependencies,
} from "#src/modules/subscriptions/index";
import { buildTestApp, type TestActor } from "#test/helpers/buildTestApp";

const TEST_DB_URL =
  process.env.TEST_DATABASE_URL ??
  "postgres://postgres:postgres@127.0.0.1:5321/dnd_campaign_manager_test";

const ID = {
  ruleset: "10000000-0000-4000-8000-000000005001",
  gm: "a0000000-0000-4000-8000-000000005001",
  player: "a0000000-0000-4000-8000-000000005002",
  campaign: "c0000000-0000-4000-8000-000000005001",
  archived: "c0000000-0000-4000-8000-000000005002",
} as const;

const GM: TestActor = { actorId: ID.gm, systemRole: "USER" };
const PLAYER: TestActor = { actorId: ID.player, systemRole: "USER" };
const MIB = 1024 * 1024;
const GIB = 1024 * MIB;

describe("subscriptions over HTTP", () => {
  const pool = createPgPool(TEST_DB_URL);
  const db = createDrizzleDb(pool);
  const sent: Array<{ audience: Parameters<RealtimeBroker["invalidate"]>[0]; message: InvalidateMessage }> = [];
  const { app, injectAs } = buildTestApp({
    publicPorts: {
      realtime: {
        invalidate: (audience, message) => {
          sent.push({ audience, message });
        },
        disconnectUser: () => undefined,
        leaveCampaign: () => undefined,
        close: async () => undefined,
      },
    },
  });
  const mine = async (actor: TestActor) => {
    const response = await injectAs(actor, { method: "GET", url: "/api/v1/me/subscription" });

    expect(response.statusCode).toBe(200);
    expect(response.headers["cache-control"]).toBe("private, no-store");

    return response.json();
  };
  type Entitlement = { key: string; campaigns: unknown };
  const entitlementOf = (body: { entitlements: Entitlement[] }, key: string) =>
    body.entitlements.find((entitlement) => entitlement.key === key);
  const service = () =>
    appContainerOf(app).dependencies.require<SubscriptionsModuleDependencies>(SUBSCRIPTIONS_MODULE_DEPENDENCIES)
      .service;

  beforeAll(async () => {
    await app.ready();
  });

  beforeEach(async () => {
    sent.length = 0;
    await db.insert(rulesets).values({
      id: ID.ruleset,
      code: "DND_5E_IT_SUBSCRIPTIONS",
      name: "Ruleset",
      description: null,
      status: "ACTIVE",
      editionYear: 2024,
      sourceReference: {},
      licenseCode: "TEST",
      attribution: null,
    });
    await db.insert(users).values([
      { id: ID.gm, email: "gm@example.test", displayName: "Mira", userTag: "mira#000001", status: "ACTIVE" },
      { id: ID.player, email: "player@example.test", displayName: "Jonas", userTag: "jonas#000002", status: "ACTIVE" },
    ]);
    await db.insert(campaigns).values([
      { id: ID.campaign, ownerUserId: ID.gm, rulesetId: ID.ruleset, name: "North Reach", slug: "north-reach", status: "ACTIVE", createdBy: ID.gm },
      { id: ID.archived, ownerUserId: ID.gm, rulesetId: ID.ruleset, name: "Old Tales", slug: "old-tales", status: "ACTIVE", archivedAt: new Date(), createdBy: ID.gm },
    ]);
  });

  afterAll(async () => {
    await app.close();
    await pool.end();
  });

  it("shows the own plan, its values, the usage per account and per own campaign, and every plan to compare", async () => {
    await db.insert(mediaFiles).values({
      campaignId: ID.archived,
      scope: "CAMPAIGN",
      storageKey: "media/archived/a.bin",
      originalName: "a.pdf",
      mimeType: "application/pdf",
      sizeBytes: 3 * MIB,
      sha256: "a".repeat(64),
      status: "READY",
      uploadedBy: ID.gm,
    });

    const body = await mine(GM);

    expect(body).toMatchObject({ plan: "FREE", source: null, expiresAt: null });
    expect(entitlementOf(body, "media.accountBytes")).toEqual({
      key: "media.accountBytes",
      unit: "bytes",
      value: 10 * GIB,
      used: 3 * MIB,
      campaigns: null,
    });
    expect(entitlementOf(body, "media.campaignBytes")).toEqual({
      key: "media.campaignBytes",
      unit: "bytes",
      value: 5 * GIB,
      used: null,
      campaigns: [
        { campaignId: ID.campaign, name: "North Reach", archived: false, used: 0 },
        { campaignId: ID.archived, name: "Old Tales", archived: true, used: 3 * MIB },
      ],
    });
    expect(entitlementOf(body, "media.openUploads")).toMatchObject({ value: 5, used: 0 });
    expect(body.plans.map((plan: { plan: string }) => plan.plan)).toEqual(["FREE", "PLUS", "PRO"]);
    expect(body.plans[2].values).toContainEqual({ key: "media.accountBytes", value: 75 * GIB });
  });

  it("never shows one account another's plan or campaigns", async () => {
    await service().setPlan({ userId: ID.gm, plan: "PRO", expiresAt: null });

    const body = await mine(PLAYER);

    expect(body.plan).toBe("FREE");
    expect(entitlementOf(body, "media.campaignBytes")?.campaigns).toEqual([]);
  });

  it("takes a plan at once, tells the account's pages and lets it run out", async () => {
    // Cached as Free first: the change must not wait for the cache to expire.
    expect((await mine(GM)).plan).toBe("FREE");
    expect(await appContainerOf(app).ports.entitlements.planOf(ID.gm)).toBe("FREE");

    const until = new Date(Date.now() + 86_400_000);

    await service().setPlan({ userId: ID.gm, plan: "PLUS", expiresAt: until });

    // The account's pages, and every member of its active campaigns (read-only or not any more).
    expect(sent).toEqual([
      { audience: { kind: "user", userId: ID.gm }, message: { resource: "account", campaignId: null } },
      {
        audience: { kind: "campaignMembers", campaignId: ID.campaign },
        message: { resource: "campaign", campaignId: ID.campaign, ids: [ID.campaign] },
      },
    ]);
    expect(await mine(GM)).toMatchObject({ plan: "PLUS", source: "MANUAL", expiresAt: until.toISOString() });
    expect((await appContainerOf(app).ports.entitlements.forAccount(ID.gm))["media.campaignBytes"]).toBe(15 * GIB);

    await db.update(subscriptions).set({ expiresAt: new Date(Date.now() - 1000) });
    await appContainerOf(app).ports.cacheStore.invalidateTags(`subscriptions:account:${ID.gm}`);

    expect((await mine(GM)).plan).toBe("FREE");
  });

  it("ends a plan by setting the default plan, leaving no row", async () => {
    await service().setPlan({ userId: ID.gm, plan: "PRO", expiresAt: null });
    await service().setPlan({ userId: ID.gm, plan: "FREE", expiresAt: null });

    expect(await db.select().from(subscriptions)).toEqual([]);
    expect((await mine(GM)).plan).toBe("FREE");
  });

  it("needs a signed-in account", async () => {
    expect((await app.inject({ method: "GET", url: "/api/v1/me/subscription" })).statusCode).toBe(401);
  });
});
