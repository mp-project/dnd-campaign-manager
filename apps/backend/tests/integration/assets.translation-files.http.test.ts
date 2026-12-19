import { and, eq } from "drizzle-orm";

import { createDrizzleDb, createPgPool } from "#core/db/pool";
import { assetOrigins, assets, assetTranslations, entityChangeEvents, locations } from "#core/db/schema";
import { buildTestApp, type TestActor } from "#test/helpers/buildTestApp";
import { FULL_CAMPAIGN_IDS as ID, seedFullCampaign } from "#test/helpers/fullCampaign";

const TEST_DB_URL =
  process.env.TEST_DATABASE_URL ?? "postgres://postgres:postgres@127.0.0.1:5321/dnd_campaign_manager_test";

const GM: TestActor = { actorId: ID.gm, systemRole: "USER" };
const PLAYER: TestActor = { actorId: ID.player, systemRole: "USER" };
const OUTSIDER: TestActor = { actorId: ID.outsider, systemRole: "USER" };
const FOREIGN_GM: TestActor = { actorId: ID.foreignGm, systemRole: "USER" };

type Entry = {
  assetId: string | null;
  originAssetId: string | null;
  assetType: string;
  title: string;
  texts: { path: string; original: string | null; translation: string }[];
};
type Result = { assetId: string | null; title: string; status: string; reason: string | null; changed: number; issues: { path: string; code: string }[] };
type Page = { data: { assetId: string; assetType: string; originAssetId: string | null; texts: { path: string; original: string; translation: string | null }[] }[]; after: string | null };

const HARBOUR: Entry = {
  assetId: ID.locationAsset,
  originAssetId: null,
  assetType: "LOCATION",
  title: "Harbour",
  texts: [
    { path: "title", original: "Harbour", translation: "Port" },
    { path: "description", original: "Start", translation: "Beginning" },
  ],
};

describe("translation files", () => {
  const pool = createPgPool(TEST_DB_URL);
  const db = createDrizzleDb(pool);
  let session: ReturnType<typeof buildTestApp>;

  const url = (campaignId: string = ID.campaign) => `/api/v1/campaigns/${campaignId}/translations/en`;

  async function bring(entries: Entry[], options: { actor?: TestActor; campaignId?: string; apply?: boolean; outdated?: boolean } = {}) {
    const response = await session.injectAs(options.actor ?? GM, {
      method: "POST",
      url: `${url(options.campaignId)}/import`,
      payload: { apply: options.apply ?? true, outdated: options.outdated ?? false, entries },
    });

    expect(response.statusCode).toBe(200);
    return response.json<{ entries: Result[] }>().entries;
  }

  const held = async (assetId: string) =>
    (await db.select().from(assetTranslations).where(and(eq(assetTranslations.assetId, assetId), eq(assetTranslations.language, "en"))))[0];

  beforeAll(async () => {
    session = buildTestApp();
    await session.app.ready();
  });

  beforeEach(async () => {
    await seedFullCampaign(db);
    await db.update(assets).set({ language: "de" }).where(eq(assets.campaignId, ID.campaign));
  });

  afterAll(async () => {
    await session.app.close();
    await pool.end();
  });

  it("lists the campaign's content page by page, without members' own content and archived content", async () => {
    await db.update(assets).set({ status: "ARCHIVED" }).where(eq(assets.id, ID.npcAsset));
    const seen: Page["data"] = [];
    let after: string | null = null;

    do {
      const response = await session.injectAs(GM, { method: "GET", url: `${url()}?limit=5${after ? `&after=${after}` : ""}` });

      expect(response.statusCode).toBe(200);
      const page = response.json<Page>();
      seen.push(...page.data);
      after = page.after;
    } while (after);

    const ids = seen.map((content) => content.assetId);
    expect(new Set(ids).size).toBe(ids.length);
    expect(ids).toContain(ID.locationAsset);
    expect(ids).not.toContain(ID.npcAsset);
    expect(ids).not.toContain(ID.noteAsset);
    expect(seen.find((content) => content.assetId === ID.locationAsset)?.texts).toContainEqual(
      expect.objectContaining({ path: "description", original: "Start" }),
    );

    const places = await session.injectAs(GM, { method: "GET", url: `${url()}?assetType=LOCATION` });
    expect(places.json<Page>().data.map((content) => content.assetType)).toEqual(["LOCATION"]);
    expect((await session.injectAs(PLAYER, { method: "GET", url: url() })).statusCode).toBe(403);
    expect((await session.injectAs(OUTSIDER, { method: "GET", url: url() })).statusCode).toBe(404);
  });

  it("only tells what would change until it is applied, then adds the texts as one action", async () => {
    const before = await db.select().from(locations).where(eq(locations.assetId, ID.locationAsset));

    expect(await bring([HARBOUR], { apply: false })).toEqual([
      { assetId: ID.locationAsset, title: "Harbour", status: "NEW", reason: null, changed: 2, issues: [] },
    ]);
    expect(await held(ID.locationAsset)).toBeUndefined();

    expect((await bring([HARBOUR]))[0]).toMatchObject({ status: "NEW", changed: 2 });
    expect(await held(ID.locationAsset)).toMatchObject({ title: "Port", texts: { description: "Beginning" } });
    expect(await db.select().from(locations).where(eq(locations.assetId, ID.locationAsset))).toEqual(before);
    expect(await db.select().from(entityChangeEvents).where(eq(entityChangeEvents.entityType, "assetTranslation"))).toHaveLength(1);

    expect((await bring([HARBOUR]))[0]).toMatchObject({ status: "UNCHANGED", changed: 0 });
    const onlyTitle = { ...HARBOUR, texts: [{ path: "title", original: "Harbour", translation: "Haven" }] };
    expect((await bring([onlyTitle]))[0]).toMatchObject({ status: "CHANGED", changed: 1 });
    expect(await held(ID.locationAsset)).toMatchObject({ title: "Haven", texts: { description: "Beginning" } });
  });

  it("leaves out texts whose original changed unless asked for, unknown texts and too long ones", async () => {
    const entry = {
      ...HARBOUR,
      texts: [
        { path: "title", original: "Harbour", translation: "x".repeat(190) },
        { path: "description", original: "An older start", translation: "Beginning" },
        { path: "nowhere", original: null, translation: "Lost" },
      ],
    };
    const [result] = await bring([entry]);

    expect(result).toMatchObject({ status: "UNCHANGED", changed: 0 });
    expect(result?.issues).toEqual([
      { path: "title", code: "TOO_LONG" },
      { path: "description", code: "OUTDATED" },
      { path: "nowhere", code: "UNKNOWN_TEXT" },
    ]);
    expect((await bring([entry], { outdated: true }))[0]).toMatchObject({ status: "NEW", changed: 1 });
    expect(await held(ID.locationAsset)).toMatchObject({ title: null, texts: { description: "Beginning" } });
  });

  it("finds content by its origin or name in another campaign and names mentioned content there", async () => {
    const [copy, guard] = ["d9000000-0000-4000-8000-000000000001", "d9000000-0000-4000-8000-000000000002"] as const;
    const common = { scope: "CAMPAIGN" as const, origin: "CUSTOM" as const, campaignId: ID.foreignCampaign, status: "ACTIVE" as const, language: "de" as const };

    await db.insert(assets).values([
      { ...common, id: copy, title: "Hafen", slug: "hafen", assetType: "LOCATION" },
      { ...common, id: guard, title: "Wache", slug: "wache", assetType: "LOCATION" },
    ]);
    await db.insert(locations).values([
      { campaignId: ID.foreignCampaign, assetId: copy, locationType: "CITY", description: "Start" },
      { campaignId: ID.foreignCampaign, assetId: guard, locationType: "BUILDING", description: "Tor" },
    ]);
    await db.insert(assetOrigins).values({ assetId: copy, campaignId: ID.foreignCampaign, originAssetId: ID.locationAsset });

    const results = await bring(
      [
        HARBOUR,
        {
          assetId: null,
          originAssetId: null,
          assetType: "LOCATION",
          title: "wache",
          texts: [{ path: "description", original: "Tor", translation: `To @[Harbour](location:${ID.locationAsset}) and @[Master](npc:${ID.npcAsset})` }],
        },
        { ...HARBOUR, assetId: null, title: "Nowhere" },
      ],
      { actor: FOREIGN_GM, campaignId: ID.foreignCampaign },
    );

    expect(results.map((result) => [result.assetId, result.status])).toEqual([
      [copy, "NEW"],
      [guard, "NEW"],
      [null, "UNMATCHED"],
    ]);
    expect(await held(guard)).toMatchObject({ texts: { description: `To @[Harbour](location:${copy}) and Master` } });
    expect(await held(ID.locationAsset)).toBeUndefined();
  });

  it("refuses what can't be translated and treats content the person may not edit as not found", async () => {
    await db.update(assets).set({ language: null }).where(eq(assets.id, ID.locationAsset));

    expect((await bring([HARBOUR]))[0]).toMatchObject({ status: "REFUSED", reason: "originalLanguageMissing" });
    expect((await bring([HARBOUR], { actor: PLAYER }))[0]).toEqual({
      assetId: null,
      title: "Harbour",
      status: "UNMATCHED",
      reason: null,
      changed: 0,
      issues: [],
    });
    const outside = await session.injectAs(OUTSIDER, { method: "POST", url: `${url()}/import`, payload: { apply: true, outdated: false, entries: [HARBOUR] } });
    expect(outside.statusCode).toBe(404);
  });
});
