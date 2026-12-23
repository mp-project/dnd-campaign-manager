import { eq } from "drizzle-orm";

import { createDrizzleDb, createPgPool } from "#core/db/pool";
import { campaignImports, campaigns, contentInstalls, locations, marketplacePackages, rulesets, users } from "#core/db/schema";
import { buildTestApp, type TestActor } from "#test/helpers/buildTestApp";
import { runDurableHandlers } from "#test/helpers/durableHandlers";
import { globalContent } from "#test/helpers/globalContent";
import { marketplaceDecisions } from "#test/helpers/marketplaceDecisions";

const TEST_DB_URL =
  process.env.TEST_DATABASE_URL ??
  "postgres://postgres:postgres@127.0.0.1:5321/dnd_campaign_manager_test";

const ID = {
  ruleset: "10000000-0000-4000-8000-000000002024",
  oldRuleset: "10000000-0000-4000-8000-000000002014",
  gm: "a0000000-0000-4000-8000-000000000001",
  admin: "a0000000-0000-4000-8000-000000000007",
  author: "a0000000-0000-4000-8000-000000000009",
} as const;

const GM: TestActor = { actorId: ID.gm, systemRole: "USER" };
const ADMIN: TestActor = { actorId: ID.admin, systemRole: "ADMIN" };
const AUTHOR: TestActor = { actorId: ID.author, systemRole: "USER" };

type OwnPackage = { id: string; official: boolean; offeredOnCreate: boolean; listed: boolean; versions: { id: string; status: string }[] };

describe("official campaigns and packages offered to new campaigns", () => {
  const pool = createPgPool(TEST_DB_URL);
  const db = createDrizzleDb(pool);
  let session: ReturnType<typeof buildTestApp>;

  const run = () => runDurableHandlers(session.app, db);

  async function createIn<T>(as: TestActor, campaignId: string, path: string, payload: Record<string, unknown>): Promise<T> {
    const response = await session.injectAs(as, { method: "POST", url: `/api/v1/campaigns/${campaignId}/${path}`, payload });

    expect({ status: response.statusCode, body: response.statusCode === 201 ? null : response.json() }).toEqual({ status: 201, body: null });
    return response.json<T>();
  }

  async function officialCampaign(name = "Test Offizielles Abenteuer", rulesetId: string = ID.ruleset): Promise<{ id: string }> {
    const response = await session.injectAs(ADMIN, {
      method: "POST",
      url: "/api/v1/official/campaigns",
      payload: { name, rulesetId, officialContent: false },
    });

    expect(response.statusCode).toBe(201);
    return response.json<{ id: string }>();
  }

  async function ownPackages(as: TestActor = ADMIN): Promise<OwnPackage[]> {
    const response = await session.injectAs(as, { method: "GET", url: "/api/v1/me/marketplace/packages" });

    expect(response.statusCode).toBe(200);
    return response.json<{ data: OwnPackage[] }>().data;
  }

  /** An official content package of a place, built at once (no review). */
  async function officialPackage(campaignId: string, title: string, place: string): Promise<OwnPackage> {
    const location = await createIn<{ assetId: string }>(ADMIN, campaignId, "locations", { name: place, type: "CITY" });
    const response = await session.injectAs(ADMIN, {
      method: "POST",
      url: `/api/v1/campaigns/${campaignId}/marketplace/packages`,
      payload: { kind: "CONTENT", title, summary: "Ein Ort", language: "de", label: "1.0", license: { code: "QUESTARIA", attribution: null }, rightsConfirmed: true, assetIds: [location.assetId] },
    });

    expect(response.statusCode).toBe(202);
    await run();
    return (await ownPackages()).find((entry) => entry.id === response.json<{ id: string }>().id) as OwnPackage;
  }

  /** An official content package holding rule content of the campaign: it carries the campaign's edition. */
  async function officialRulePackage(campaignId: string, title: string): Promise<OwnPackage> {
    const feature = await createIn<{ assetId: string }>(ADMIN, campaignId, "features", { name: "Test Wachsamkeit", featureType: "PASSIVE" });
    const response = await session.injectAs(ADMIN, {
      method: "POST",
      url: `/api/v1/campaigns/${campaignId}/marketplace/packages`,
      payload: { kind: "CONTENT", title, summary: "Ein Merkmal", language: "de", label: "1.0", license: { code: "QUESTARIA", attribution: null }, rightsConfirmed: true, assetIds: [feature.assetId] },
    });

    expect(response.statusCode).toBe(202);
    await run();
    return (await ownPackages()).find((entry) => entry.id === response.json<{ id: string }>().id) as OwnPackage;
  }

  const offer = (packageId: string, offered = true, as: TestActor = ADMIN) =>
    session.injectAs(as, { method: "PUT", url: `/api/v1/official/packages/${packageId}/offered`, payload: { offered } });

  beforeAll(async () => {
    session = buildTestApp();
    await session.app.ready();
  });

  beforeEach(async () => {
    await db.insert(rulesets).values([
      { id: ID.ruleset, code: "OFFICIAL_2024", name: "Offiziell 2024", editionYear: 2024, status: "ACTIVE", sourceReference: {}, licenseCode: "TEST" },
      { id: ID.oldRuleset, code: "OFFICIAL_2014", name: "Offiziell 2014", editionYear: 2014, status: "ACTIVE", sourceReference: {}, licenseCode: "TEST" },
    ]);
    await db.insert(users).values(
      [ID.gm, ID.admin, ID.author].map((id) => ({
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

  it("keeps official campaigns of the system account, apart from every campaign list, without members", async () => {
    const created = await officialCampaign();
    const [row] = await db.select().from(campaigns).where(eq(campaigns.id, created.id));
    const listed = await session.injectAs(ADMIN, { method: "GET", url: "/api/v1/official/campaigns" });
    const ownList = await session.injectAs(ADMIN, { method: "GET", url: "/api/v1/campaigns" });
    const invitation = await session.injectAs(ADMIN, {
      method: "POST",
      url: `/api/v1/campaigns/${created.id}/invitations`,
      payload: { email: "someone@example.test", role: "PLAYER" },
    });

    expect(row).toMatchObject({ kind: "OFFICIAL" });
    expect(row?.ownerUserId).not.toBe(ID.admin);
    expect(listed.json()).toEqual({
      data: [expect.objectContaining({ id: created.id, name: "Test Offizielles Abenteuer", ruleset: { id: ID.ruleset, name: "Offiziell 2024", editionYear: 2024 } })],
    });
    expect(ownList.json<{ data: { id: string }[] }>().data.map((campaign) => campaign.id)).not.toContain(created.id);
    expect(invitation.statusCode).toBe(409);
    expect((await session.injectAs(GM, { method: "GET", url: "/api/v1/official/campaigns" })).statusCode).toBe(403);
  });

  it("publishes official packages without review, which administrators offer to new campaigns", async () => {
    const created = await officialCampaign();
    const published = await officialPackage(created.id, "Test Offizieller Hafen", "Test Hafen");

    expect(published).toMatchObject({ official: true, offeredOnCreate: false, listed: true, versions: [{ status: "APPROVED" }] });

    expect((await offer(published.id, true, GM)).statusCode).toBe(403);
    expect((await offer(published.id)).statusCode).toBe(204);
    expect((await ownPackages()).find((entry) => entry.id === published.id)).toMatchObject({ offeredOnCreate: true });

    const offered = await session.injectAs(GM, { method: "GET", url: "/api/v1/marketplace/packages?offered=true&editionYear=2024" });

    expect(offered.json<{ data: { id: string; offeredOnCreate: boolean }[] }>().data).toEqual([
      expect.objectContaining({ id: published.id, offeredOnCreate: true }),
    ]);

    // A community package is never offered.
    const own = await session.injectAs(AUTHOR, { method: "POST", url: "/api/v1/campaigns", payload: { name: "Test Eigene", rulesetId: ID.ruleset, officialContent: false } });
    const place = await createIn<{ assetId: string }>(AUTHOR, own.json<{ id: string }>().id, "locations", { name: "Test Dorf", type: "VILLAGE" });
    const community = await session.injectAs(AUTHOR, {
      method: "POST",
      url: `/api/v1/campaigns/${own.json<{ id: string }>().id}/marketplace/packages`,
      payload: { kind: "CONTENT", title: "Test Dorfpaket", summary: "Ein Dorf", language: "de", label: "1.0", license: { code: "QUESTARIA", attribution: null }, rightsConfirmed: true, assetIds: [place.assetId] },
    });

    await run();
    await marketplaceDecisions(session.app).approve((await ownPackages(AUTHOR))[0]?.versions[0]?.id as string);
    expect((await offer(community.json<{ id: string }>().id)).json()).toMatchObject({ error: { details: { reason: "notOfferable" } } });
  }, 30_000);

  it("builds the packages chosen with a new campaign one after another, read-only until the last", async () => {
    const created = await officialCampaign();
    const harbour = await officialPackage(created.id, "Test Offizieller Hafen", "Test Hafen");
    const village = await officialPackage(created.id, "Test Offizielles Dorf", "Test Dorf");

    await offer(harbour.id);
    await offer(village.id);

    const response = await session.injectAs(GM, {
      method: "POST",
      url: "/api/v1/campaigns",
      payload: { name: "Test Mit Paketen", rulesetId: ID.ruleset, officialContent: false, officialPackages: [harbour.id, village.id] },
    });

    expect(response.statusCode).toBe(201);
    const campaignId = response.json<{ id: string }>().id;
    const building = await session.injectAs(GM, { method: "GET", url: `/api/v1/campaigns/${campaignId}` });

    expect(building.json()).toMatchObject({ readOnly: "IMPORTING" });

    await run();

    const imports = await db.select().from(campaignImports).where(eq(campaignImports.campaignId, campaignId));
    const places = await db.select().from(locations).where(eq(locations.campaignId, campaignId));
    const installs = await db.select().from(contentInstalls).where(eq(contentInstalls.campaignId, campaignId));
    const done = await session.injectAs(GM, { method: "GET", url: `/api/v1/campaigns/${campaignId}` });

    expect(imports.map((row) => ({ status: row.status, auto: row.autoConfirm, packageId: row.packageId })).sort((a, b) => String(a.packageId).localeCompare(String(b.packageId)))).toEqual(
      [harbour.id, village.id].sort().map((packageId) => ({ status: "DONE", auto: true, packageId })),
    );
    expect(places).toHaveLength(2);
    expect(installs.map((row) => row.sourceId).sort()).toEqual([harbour.id, village.id].sort());
    expect(done.json()).toMatchObject({ readOnly: null });
  }, 30_000);

  it("takes the chosen packages after the official base package", async () => {
    const feature = await globalContent(session.app).create(ADMIN, "FEATURE", {
      name: "Zähigkeit",
      code: "toughness",
      featureType: "PASSIVE",
      rulesetPolicy: "RESTRICTED",
      rulesetIds: [ID.ruleset],
    });
    const created = await officialCampaign();
    const harbour = await officialPackage(created.id, "Test Offizieller Hafen", "Test Hafen");

    expect(feature.statusCode).toBe(201);
    await offer(harbour.id);
    const response = await session.injectAs(GM, {
      method: "POST",
      url: "/api/v1/campaigns",
      payload: { name: "Test Mit Grundpaket", rulesetId: ID.ruleset, officialPackages: [harbour.id] },
    });
    const campaignId = response.json<{ id: string }>().id;
    const queued = await db.select().from(campaignImports).where(eq(campaignImports.campaignId, campaignId));

    // Only the base package runs; the chosen one waits on it.
    expect(queued.map((row) => ({ type: row.contentType, followUps: row.followUps.map((item) => item.packageId) }))).toEqual([
      { type: "official", followUps: [harbour.id] },
    ]);

    await run();

    const imports = await db.select().from(campaignImports).where(eq(campaignImports.campaignId, campaignId));
    const features = await session.injectAs(GM, { method: "GET", url: `/api/v1/campaigns/${campaignId}/catalog/features` });

    expect(imports.map((row) => [row.contentType, row.status]).sort()).toEqual([["official", "DONE"], ["package", "DONE"]]);
    expect(features.json<{ data: { code: string }[] }>().data.map((entry) => entry.code)).toEqual(["toughness"]);
    expect(await db.select().from(locations).where(eq(locations.campaignId, campaignId))).toHaveLength(1);
  }, 30_000);

  it("keeps edition-free official content in the official library, its packages fitting every edition", async () => {
    const first = await session.injectAs(ADMIN, { method: "POST", url: "/api/v1/official/library" });
    const again = await session.injectAs(ADMIN, { method: "POST", url: "/api/v1/official/library" });
    const library = first.json<{ library: { id: string } }>().library;
    const [row] = await db.select().from(campaigns).where(eq(campaigns.id, library.id));

    expect([first.statusCode, again.statusCode]).toEqual([201, 200]);
    expect(again.json()).toEqual(first.json());
    expect(row?.kind).toBe("LIBRARY");
    expect(row?.ownerUserId).not.toBe(ID.admin);
    expect((await session.injectAs(GM, { method: "GET", url: "/api/v1/official/library" })).statusCode).toBe(403);

    const story = await officialPackage(library.id, "Test Offizielle Stadt", "Test Stadt");
    const campaign = await officialCampaign();
    const rules = await officialRulePackage(campaign.id, "Test Offizielle Merkmale");
    const neutralFromCampaign = await officialPackage(campaign.id, "Test Offizieller Hafen", "Test Hafen");

    const editionOf = async (id: string) =>
      (await db.select({ editionYear: marketplacePackages.editionYear }).from(marketplacePackages).where(eq(marketplacePackages.id, id)))[0]?.editionYear;

    expect(story).toMatchObject({ official: true, listed: true, versions: [{ status: "APPROVED" }] });
    expect(rules).toMatchObject({ official: true });
    expect(await editionOf(story.id)).toBeNull();
    expect(await editionOf(rules.id)).toBe(2024);
    expect(await editionOf(neutralFromCampaign.id)).toBeNull();

    // An edition-free package is offered to a new campaign of any edition.
    await offer(story.id);
    const old = await session.injectAs(GM, {
      method: "POST",
      url: "/api/v1/campaigns",
      payload: { name: "Test Alte Edition", rulesetId: ID.oldRuleset, officialContent: false, officialPackages: [story.id] },
    });

    expect(old.statusCode).toBe(201);
  }, 30_000);

  it("refuses packages not offered for the campaign's edition", async () => {
    const created = await officialCampaign();
    const harbour = await officialRulePackage(created.id, "Test Offizielle Merkmale");
    const unoffered = await session.injectAs(GM, {
      method: "POST",
      url: "/api/v1/campaigns",
      payload: { name: "Test Ohne Angebot", rulesetId: ID.ruleset, officialContent: false, officialPackages: [harbour.id] },
    });

    await offer(harbour.id);
    const otherEdition = await session.injectAs(GM, {
      method: "POST",
      url: "/api/v1/campaigns",
      payload: { name: "Test Alte Edition", rulesetId: ID.oldRuleset, officialContent: false, officialPackages: [harbour.id] },
    });

    expect(unoffered.statusCode).toBe(409);
    expect(unoffered.json()).toMatchObject({ error: { details: { reason: "packageNotOffered", packageIds: [harbour.id] } } });
    expect(otherEdition.json()).toMatchObject({ error: { details: { reason: "packageNotOffered" } } });
    expect(await db.select().from(campaigns).where(eq(campaigns.ownerUserId, ID.gm))).toEqual([]);
  });
});
