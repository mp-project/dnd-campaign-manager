import { and, eq, sql } from "drizzle-orm";

import { createDrizzleDb, createPgPool } from "#core/db/pool";
import { AdminChangeListener, type AdminChange } from "#core/events/adminChanges";
import { createLogger } from "#core/log/logger";
import { Readable } from "node:stream";

import { assets, campaignImports, contentInstalls, entityChangeEvents, entityChangeFields, eventOutbox, marketplacePackageVersions, marketplaceReports, mediaFiles, mediaVariants, notifications, rulesets, users } from "#core/db/schema";
import type { DomainEvent } from "#core/events/DomainEvent";
import { appContainerOf } from "#src/app";
import { IMPORT_EXPORT_MODULE_DEPENDENCIES, type ImportExportModuleDependencies } from "#src/modules/import-export/index";
import { marketplaceDecisions } from "#test/helpers/marketplaceDecisions";
import { globalContent } from "#test/helpers/globalContent";
import { buildTestApp, type TestActor } from "#test/helpers/buildTestApp";

const TEST_DB_URL =
  process.env.TEST_DATABASE_URL ??
  "postgres://postgres:postgres@127.0.0.1:5321/dnd_campaign_manager_test";

const ID = {
  ruleset: "10000000-0000-4000-8000-000000002024",
  author: "a0000000-0000-4000-8000-000000000001",
  adopter: "a0000000-0000-4000-8000-000000000002",
  player: "a0000000-0000-4000-8000-000000000003",
  admin: "a0000000-0000-4000-8000-000000000007",
} as const;

const AUTHOR: TestActor = { actorId: ID.author, systemRole: "USER" };
const ADOPTER: TestActor = { actorId: ID.adopter, systemRole: "USER" };
const ADMIN: TestActor = { actorId: ID.admin, systemRole: "ADMIN" };

type OwnPackage = {
  id: string;
  kind: string;
  title: string;
  listed: boolean;
  adoptionCount: number;
  versions: {
    id: string;
    label: string;
    status: string;
    sizeBytes: number | null;
    failure?: string | null;
    contents: { file: string; names: string[] }[] | null;
  }[];
};
type Listed = {
  id: string;
  title: string;
  adoptionCount: number;
  versionLabel: string;
  cover: { url: string; expiresInSeconds: number } | null;
  usedIn: { id: string; slug: string; name: string }[];
};
type Import = { id: string; status: string; campaignId: string | null; packageVersionId: string | null; contentType: string };

describe("the marketplace", () => {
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

  const review = () => marketplaceDecisions(session.app);

  async function createCampaign(as: TestActor, name: string, officialContent = false): Promise<string> {
    const response = await session.injectAs(as, {
      method: "POST",
      url: "/api/v1/campaigns",
      payload: { name, rulesetId: ID.ruleset, officialContent },
    });

    expect(response.statusCode).toBe(201);
    return response.json<{ id: string }>().id;
  }

  async function createIn<T>(as: TestActor, campaignId: string, path: string, payload: Record<string, unknown>): Promise<T> {
    const response = await session.injectAs(as, { method: "POST", url: `/api/v1/campaigns/${campaignId}/${path}`, payload });

    expect({ status: response.statusCode, body: response.statusCode === 201 ? null : response.json() }).toEqual({ status: 201, body: null });
    return response.json<T>();
  }

  /** A place and a person living there: choosing the person brings the place along. */
  async function harbourWithInnkeeper(campaignId: string) {
    const harbour = await createIn<{ assetId: string }>(AUTHOR, campaignId, "locations", { name: "Test Hafen", type: "CITY" });
    const innkeeper = await createIn<{ assetId: string }>(AUTHOR, campaignId, "npcs", {
      name: "Test Wirt",
      role: "MERCHANT",
      locationAssetId: harbour.assetId,
      description: "Kennt @[Test Hafen](location:" + harbour.assetId + ") wie kein anderer.",
      gmNotes: "Schmuggelt nachts.",
      secret: "Ist der Hehler.",
    });

    return { harbour, innkeeper };
  }

  async function submit(as: TestActor, campaignId: string, payload: Record<string, unknown>) {
    return session.injectAs(as, {
      method: "POST",
      url: `/api/v1/campaigns/${campaignId}/marketplace/packages`,
      payload: { kind: "CONTENT", title: "Test Hafenpaket", summary: "Ein Hafen mit Wirt", language: "de", label: "1.0", license: { code: "QUESTARIA", attribution: null }, rightsConfirmed: true, ...payload },
    });
  }

  async function submitted(as: TestActor, campaignId: string, payload: Record<string, unknown>): Promise<OwnPackage> {
    const response = await submit(as, campaignId, payload);

    expect({ status: response.statusCode, body: response.statusCode === 202 ? null : response.json() }).toEqual({ status: 202, body: null });
    return response.json<OwnPackage>();
  }

  async function own(as: TestActor = AUTHOR): Promise<{
    data: OwnPackage[];
    usage: { used: number; limit: number };
    storage: { usedBytes: number; libraryBytes: number; limitBytes: number };
  }> {
    const response = await session.injectAs(as, { method: "GET", url: "/api/v1/me/marketplace/packages" });

    expect(response.statusCode).toBe(200);
    return response.json();
  }

  async function browse(as: TestActor = ADOPTER, query = ""): Promise<Listed[]> {
    const response = await session.injectAs(as, { method: "GET", url: `/api/v1/marketplace/packages${query}` });

    expect(response.statusCode).toBe(200);
    return response.json<{ data: Listed[] }>().data;
  }

  /** Submits, builds and approves the first version of a package. */
  async function publishApproved(campaignId: string, payload: Record<string, unknown>): Promise<OwnPackage> {
    const created = await submitted(AUTHOR, campaignId, payload);

    await runDurableHandlers();
    await review().approve(created.versions[0]?.id as string);
    await runDurableHandlers();
    return (await own()).data.find((entry) => entry.id === created.id) as OwnPackage;
  }

  async function importOf(id: string): Promise<typeof campaignImports.$inferSelect> {
    const [row] = await db.select().from(campaignImports).where(eq(campaignImports.id, id));

    return row as typeof campaignImports.$inferSelect;
  }

  beforeAll(async () => {
    session = buildTestApp();
    await session.app.ready();
  });

  beforeEach(async () => {
    await db
      .insert(rulesets)
      .values({ id: ID.ruleset, code: "MARKET_2024", editionYear: 2024, name: "Market", status: "ACTIVE", sourceReference: {}, licenseCode: "TEST" });
    await db.insert(users).values(
      [ID.author, ID.adopter, ID.player, ID.admin].map((id) => ({
        id,
        email: `${id}@example.test`,
        displayName: id === ID.author ? "Test Autorin" : "Test Nutzer",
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

  it("undoes a licence stated for content from before licences existed", async () => {
    const source = await createCampaign(AUTHOR, "Test Altbestand");
    const { harbour } = await harbourWithInnkeeper(source);
    const url = `/api/v1/campaigns/${source}/assets/${harbour.assetId}/license`;
    await db
      .delete(entityChangeFields)
      .where(and(eq(entityChangeFields.entityId, harbour.assetId), eq(entityChangeFields.field, "license")));

    const { assetVersion } = (await session.injectAs(AUTHOR, { method: "GET", url })).json<{ assetVersion: number }>();
    await session.injectAs(AUTHOR, { method: "PUT", url, payload: { expectedVersion: assetVersion, license: { code: "SRD_5_1", attribution: null } } });
    expect((await session.injectAs(AUTHOR, { method: "PUT", url, payload: { expectedVersion: assetVersion, license: null } })).statusCode).toBe(412);

    const [entry] = await db
      .select({ actionId: entityChangeEvents.actionId })
      .from(entityChangeEvents)
      .where(and(eq(entityChangeEvents.entityId, harbour.assetId), eq(entityChangeEvents.action, "asset.updateLicense")));
    const undone = await session.injectAs(AUTHOR, { method: "POST", url: `/api/v1/history/actions/${entry?.actionId}/revert`, payload: {} });

    expect(undone.statusCode).toBe(200);
    expect((await session.injectAs(AUTHOR, { method: "GET", url })).json()).toMatchObject({ license: null });
  });

  it("collects the licences of a package's content, hands them on and asks for the author's own", async () => {
    const source = await createCampaign(AUTHOR, "Test Lizenzen");
    const { harbour, innkeeper } = await harbourWithInnkeeper(source);
    const url = `/api/v1/campaigns/${source}/assets/${harbour.assetId}/license`;
    const version = (await session.injectAs(AUTHOR, { method: "GET", url })).json<{ assetVersion: number; license: unknown; editable: boolean }>();

    expect(version).toMatchObject({ license: null, editable: true });
    const state = (as: TestActor, license: unknown, expectedVersion = version.assetVersion) =>
      session.injectAs(as, { method: "PUT", url, payload: { expectedVersion, license } });

    expect((await state(AUTHOR, { code: "SRD_5_1", attribution: "Jemand" })).statusCode).toBe(400);
    expect((await state(AUTHOR, { code: "CC_BY_4_0", attribution: null })).statusCode).toBe(400);
    expect((await state(ADOPTER, { code: "SRD_5_1", attribution: null })).statusCode).toBe(404);
    const stated = await state(AUTHOR, { code: "SRD_5_1", attribution: null });
    expect(stated.json()).toMatchObject({ license: { code: "SRD_5_1", attribution: null }, assetVersion: version.assetVersion + 1 });

    const spoken = await session.injectAs(AUTHOR, {
      method: "PUT",
      url: url.replace(/license$/, "language"),
      payload: { expectedVersion: version.assetVersion + 1, language: "de" },
    });
    expect(spoken.statusCode).toBe(200);

    const missing = await submit(AUTHOR, source, { assetIds: [innkeeper.assetId], license: undefined });
    expect(missing.statusCode).toBe(409);
    expect(missing.json()).toMatchObject({ error: { details: { reason: "licenseRequired" } } });
    const unconfirmed = await submit(AUTHOR, source, { assetIds: [innkeeper.assetId], rightsConfirmed: undefined });
    expect(unconfirmed.json()).toMatchObject({ error: { details: { reason: "rightsUnconfirmed" } } });
    expect((await submit(AUTHOR, source, { assetIds: [innkeeper.assetId], rightsConfirmed: false })).statusCode).toBe(400);
    expect((await submit(AUTHOR, source, { assetIds: [innkeeper.assetId], license: { code: "SRD_5_1", attribution: null } })).statusCode).toBe(400);

    const own = { code: "CC_BY_4_0", attribution: "Test Autorin" };
    const created = await submitted(AUTHOR, source, { assetIds: [innkeeper.assetId], license: own });
    await runDurableHandlers();
    const [built] = await db.select().from(marketplacePackageVersions).where(eq(marketplacePackageVersions.packageId, created.id));
    expect(built?.rightsConfirmedAt).toEqual(built?.submittedAt);
    await review().approve(built?.id as string);

    const page = await session.injectAs(ADOPTER, { method: "GET", url: `/api/v1/marketplace/packages/${created.id}` });
    expect(page.json<{ version: { licenses: unknown[] } }>().version.licenses).toEqual([
      { ...own, count: 1 },
      { code: "SRD_5_1", attribution: null, count: 1 },
    ]);

    const target = await createCampaign(ADOPTER, "Test Lizenzziel");
    const started = (
      await session.injectAs(ADOPTER, { method: "POST", url: `/api/v1/campaigns/${target}/marketplace/adoptions`, payload: { packageId: created.id } })
    ).json<Import>();
    await runDurableHandlers();
    await session.injectAs(ADOPTER, {
      method: "POST",
      url: `/api/v1/campaigns/${target}/imports/${started.id}/confirm`,
      payload: { strategy: "SKIP", actions: {} },
    });
    await runDurableHandlers();
    const copies = await db.select({ title: assets.title, license: assets.license, language: assets.language }).from(assets).where(eq(assets.campaignId, target));
    expect(copies).toEqual(
      expect.arrayContaining([
        { title: "Test Hafen", license: { code: "SRD_5_1", attribution: null }, language: "de" },
        { title: "Test Wirt", license: own, language: "de" },
      ]),
    );

    const next = await submitted(AUTHOR, source, { packageId: created.id, assetIds: [innkeeper.assetId], label: "1.1", license: undefined });
    expect(next.versions.find((entry) => entry.label === "1.1")).toMatchObject({ license: own });
  }, 30_000);

  it("describes a package in further languages, finds it under each and names its content in theirs", async () => {
    const source = await createCampaign(AUTHOR, "Test Sprachen");
    const { innkeeper } = await harbourWithInnkeeper(source);
    const asset = `/api/v1/campaigns/${source}/assets/${innkeeper.assetId}`;
    const stated = (await session.injectAs(AUTHOR, { method: "GET", url: `${asset}/license` })).json<{ assetVersion: number }>();

    expect((await session.injectAs(AUTHOR, { method: "PUT", url: `${asset}/language`, payload: { expectedVersion: stated.assetVersion, language: "de" } })).statusCode).toBe(200);
    const translated = await session.injectAs(AUTHOR, {
      method: "PUT",
      url: `${asset}/translations/en`,
      payload: { expectedVersion: null, texts: { title: "Test Innkeeper", description: "Knows the harbour like nobody else." } },
    });
    expect(translated.statusCode).toBe(200);

    const english = { title: "Test Harbour Package", summary: "A harbour with an innkeeper", description: "With **one** innkeeper." };
    expect((await submit(AUTHOR, source, { assetIds: [innkeeper.assetId], translations: { de: english } })).statusCode).toBe(400);
    const created = await publishApproved(source, { assetIds: [innkeeper.assetId], translations: { en: english } });

    expect((await browse(ADOPTER, "?language=en")).map((entry) => entry.id)).toEqual([created.id]);
    expect((await browse(ADOPTER, "?language=de")).map((entry) => entry.id)).toEqual([created.id]);
    expect((await browse(ADOPTER, "?q=innkeeper")).map((entry) => entry.id)).toEqual([created.id]);
    expect(await browse(ADOPTER, "?q=Lighthouse")).toEqual([]);
    expect((await browse())[0]).toMatchObject({ translations: { en: { title: english.title, summary: english.summary } } });

    const page = (await session.injectAs(ADOPTER, { method: "GET", url: `/api/v1/marketplace/packages/${created.id}` })).json<{
      title: string;
      translations: Record<string, { title: string; descriptionHtml: string }>;
      version: { contents: { file: string; names: string[]; translations: Record<string, { names: string[] }>; entries: { name: string; translations: Record<string, unknown> }[] }[] };
    }>();
    expect(page.title).toBe("Test Hafenpaket");
    expect(page.translations.en).toMatchObject({ title: english.title, descriptionHtml: expect.stringContaining("<strong>one</strong>") });
    const people = page.version.contents.find((kind) => kind.file === "npcs");
    expect(people?.names).toEqual(["Test Wirt"]);
    expect(people?.translations).toEqual({ en: { names: ["Test Innkeeper"] } });
    expect(people?.entries[0]).toMatchObject({
      name: "Test Wirt",
      translations: { en: { name: "Test Innkeeper", summary: null, descriptionHtml: "<p>Knows the harbour like nobody else.</p>\n" } },
    });
    expect(page.version.contents.find((kind) => kind.file === "locations")?.translations).toEqual({});

    const next = await submitted(AUTHOR, source, { packageId: created.id, assetIds: [innkeeper.assetId], label: "1.1" });
    const kept = next.versions.find((entry) => entry.label === "1.1");
    expect(kept).toMatchObject({ translations: { en: english } });
    await runDurableHandlers();
    await review().approve(kept?.id as string);
    const switched = await submitted(AUTHOR, source, { packageId: created.id, assetIds: [innkeeper.assetId], label: "1.2", language: "en", title: english.title });
    await runDurableHandlers();
    expect(switched.versions.find((entry) => entry.label === "1.2")).toMatchObject({ language: "en", translations: {} });
  }, 30_000);

  it("publishes chosen content with what it names, shows it only once approved, and adopts it as an import", async () => {
    const source = await createCampaign(AUTHOR, "Test Quelle");
    const { harbour, innkeeper } = await harbourWithInnkeeper(source);
    // A species with a variant nobody chose: reading which species a variant belongs to must not take it along.
    const elf = await createIn<{ id: string }>(AUTHOR, source, "species", {
      name: "Test Elf",
      creatureType: "HUMANOID",
      lifespanMode: "SPECIES_SPECIFIC",
      sizeOptions: [{ size: "MEDIUM", isDefault: true }],
      movementModes: [{ mode: "WALK", distanceFeet: 30, isBase: true }],
      ageProfile: { adulthoodAge: 100, typicalLifespan: 750 },
      variantGroups: [{ code: "lineage", name: "Linie", minimumSelections: 1, maximumSelections: 1, required: true }],
    });
    await createIn(AUTHOR, source, `species/${elf.id}/variants`, { name: "Test Drow", variantGroupCode: "lineage" });

    const selection = await session.injectAs(AUTHOR, {
      method: "POST",
      url: `/api/v1/campaigns/${source}/marketplace/selection`,
      payload: { assetIds: [innkeeper.assetId, "b0000000-0000-4000-8000-00000000dead"] },
    });

    expect(selection.statusCode).toBe(200);
    expect(selection.json()).toMatchObject({
      included: expect.arrayContaining([
        expect.objectContaining({ assetId: innkeeper.assetId, file: "npcs" }),
        expect.objectContaining({ assetId: harbour.assetId, file: "locations" }),
      ]),
      official: [],
      refused: ["b0000000-0000-4000-8000-00000000dead"],
    });

    const created = await submitted(AUTHOR, source, { assetIds: [innkeeper.assetId] });

    expect(created).toMatchObject({ kind: "CONTENT", listed: false, versions: [{ label: "1.0", status: "BUILDING" }] });
    expect(await browse()).toEqual([]);

    await runDurableHandlers();
    const built = (await own()).data[0] as OwnPackage;

    expect(built.versions[0]).toMatchObject({ status: "IN_REVIEW" });
    expect(built.versions[0]?.contents).toEqual([
      expect.objectContaining({ file: "locations", names: ["Test Hafen"] }),
      expect.objectContaining({ file: "npcs", names: ["Test Wirt"] }),
    ]);
    expect(await browse()).toEqual([]);

    await review().approve(built.versions[0]?.id as string);
    await runDurableHandlers();

    const [letter] = await db.select().from(notifications).where(eq(notifications.userId, ID.author));

    expect(letter).toMatchObject({ kind: "MARKETPLACE_APPROVED", subjectId: created.id });
    expect(await browse()).toEqual([expect.objectContaining({ id: created.id, title: "Test Hafenpaket", versionLabel: "1.0", adoptionCount: 0 })]);

    const target = await createCampaign(ADOPTER, "Test Ziel");
    const adoption = await session.injectAs(ADOPTER, {
      method: "POST",
      url: `/api/v1/campaigns/${target}/marketplace/adoptions`,
      payload: { packageId: created.id },
    });

    expect(adoption.statusCode).toBe(202);
    const started = adoption.json<Import>();

    expect(started).toMatchObject({ status: "CHECKING", campaignId: target, contentType: "package", packageVersionId: built.versions[0]?.id });

    await runDurableHandlers();
    expect((await importOf(started.id)).status).toBe("CHECKED");
    const confirmed = await session.injectAs(ADOPTER, {
      method: "POST",
      url: `/api/v1/campaigns/${target}/imports/${started.id}/confirm`,
      payload: { strategy: "SKIP", actions: {} },
    });

    expect(confirmed.statusCode).toBe(202);
    await runDurableHandlers();
    expect((await importOf(started.id)).status).toBe("DONE");

    const people = await session.injectAs(ADOPTER, { method: "GET", url: `/api/v1/campaigns/${target}/npcs` });
    const person = people.json<{ data: { name: string; location: { assetId: string } | null }[] }>().data;
    const places = (await session.injectAs(ADOPTER, { method: "GET", url: `/api/v1/campaigns/${target}/locations` })).json<{
      data: { name: string; assetId: string }[];
    }>().data;

    expect(person.map((entry) => entry.name)).toEqual(["Test Wirt"]);
    expect(places.map((entry) => entry.name)).toEqual(["Test Hafen"]);
    // The person lives in the adopting campaign's own copy of the place.
    expect(person[0]?.location?.assetId).toBe(places[0]?.assetId);

    // The version's file stays for the next adopter; the account counts once.
    const [version] = await db.select().from(marketplacePackageVersions).where(eq(marketplacePackageVersions.packageId, created.id));
    expect(await appContainerOf(session.app).ports.storagePort.exists(version?.storageKey as string)).toBe(true);
    await session.injectAs(ADOPTER, { method: "POST", url: `/api/v1/campaigns/${target}/marketplace/adoptions`, payload: { packageId: created.id } });

    const page = await session.injectAs(ADOPTER, { method: "GET", url: `/api/v1/marketplace/packages/${created.id}` });

    expect(page.json()).toMatchObject({ adoptionCount: 1, adopted: true, own: false, reported: false, author: { displayName: "Test Autorin" } });
    expect(page.json()).toMatchObject({ version: { licenses: [{ code: "QUESTARIA", attribution: null, count: 2 }] } });
    // Each piece shows what it is before anybody takes it over; game master notes and secrets stay out.
    const preview = page.json<{ version: { contents: { file: string; entries: Record<string, unknown>[] }[] } }>().version.contents.find(
      (part) => part.file === "npcs",
    )?.entries[0];
    expect(preview).toEqual({
      name: "Test Wirt",
      summary: null,
      facts: expect.objectContaining({ role: "MERCHANT", location: "Test Hafen", statBlock: false }),
      descriptionHtml: expect.stringContaining("Kennt Test Hafen wie kein anderer."),
      secret: true,
      translations: {},
    });
    expect(JSON.stringify(page.json())).not.toMatch(/Schmuggelt|Hehler/);

    // A content package doesn't become a campaign.
    const wrongWay = await session.injectAs(ADOPTER, { method: "POST", url: `/api/v1/marketplace/packages/${created.id}/adoptions` });
    expect(wrongWay.statusCode).toBe(409);
    expect(wrongWay.json()).toMatchObject({ error: { details: { reason: "packageKind" } } });
  });

  it("carries links and mentions only between its own content and names them anew in the adopting campaign", async () => {
    const source = await createCampaign(AUTHOR, "Test Quelle");
    const harbour = await createIn<{ assetId: string }>(AUTHOR, source, "locations", { name: "Test Hafen", type: "CITY" });
    const friend = await createIn<{ assetId: string }>(AUTHOR, source, "npcs", { name: "Test Freundin" });
    const rival = await createIn<{ assetId: string }>(AUTHOR, source, "npcs", { name: "Test Rivale" });
    const innkeeper = await createIn<{ assetId: string }>(AUTHOR, source, "npcs", {
      name: "Test Wirt",
      locationAssetId: harbour.assetId,
      description: `Kennt @[Test Freundin](npc:${friend.assetId}), meidet @[Test Rivale](npc:${rival.assetId}) und schreibt @[Test Autorin](user:${ID.author}).`,
    });
    const relate = async (target: string, kind: string) => {
      const response = await session.injectAs(AUTHOR, {
        method: "POST",
        url: `/api/v1/campaigns/${source}/assets/${innkeeper.assetId}/links`,
        payload: { targetAssetId: target, relationType: "NPC_RELATIONSHIP", metadata: { kind } },
      });

      expect(response.statusCode).toBe(201);
    };

    await relate(friend.assetId, "FRIEND");
    await relate(rival.assetId, "RIVAL");

    const selection = await session.injectAs(AUTHOR, {
      method: "POST",
      url: `/api/v1/campaigns/${source}/marketplace/selection`,
      payload: { assetIds: [innkeeper.assetId, friend.assetId] },
    });

    expect(selection.json()).toMatchObject({ droppedLinks: 1 });

    const published = await publishApproved(source, { assetIds: [innkeeper.assetId, friend.assetId] });
    const [version] = await db.select().from(marketplacePackageVersions).where(eq(marketplacePackageVersions.packageId, published.id));
    const inspection = await appContainerOf(session.app)
      .dependencies.require<ImportExportModuleDependencies>(IMPORT_EXPORT_MODULE_DEPENDENCIES)
      .packages.inspect(version?.storageKey as string);
    const inspected = inspection.entries.find((entry) => entry.assetId === innkeeper.assetId);

    expect(inspection.entries.map((entry) => entry.title).sort()).toEqual(["Test Freundin", "Test Hafen", "Test Wirt"]);
    // Every record as written, the links file among them, for reading all of it.
    expect(inspection.files.map((file) => file.name).sort()).toEqual(["asset-links", "locations", "npcs"]);
    expect(inspection.files.find((file) => file.name === "npcs")?.records).toEqual(
      expect.arrayContaining([expect.objectContaining({ assetId: innkeeper.assetId, asset: expect.objectContaining({ title: "Test Wirt" }) })]),
    );
    expect(inspection.campaign).toMatchObject({ name: "Test Quelle" });
    expect(inspection.links).toEqual([
      expect.objectContaining({ sourceAssetId: innkeeper.assetId, targetAssetId: friend.assetId, relationType: "NPC_RELATIONSHIP" }),
    ]);
    expect(inspected?.references).toEqual([{ assetId: harbour.assetId, path: "locationAssetId" }]);
    // What stays out of the package is only a name in its texts.
    expect(inspected?.mentions).toEqual([{ assetId: friend.assetId, type: "npc", name: "Test Freundin", path: "description" }]);

    const target = await createCampaign(ADOPTER, "Test Ziel");
    const adoption = await session.injectAs(ADOPTER, {
      method: "POST",
      url: `/api/v1/campaigns/${target}/marketplace/adoptions`,
      payload: { packageId: published.id },
    });

    await runDurableHandlers();
    await session.injectAs(ADOPTER, {
      method: "POST",
      url: `/api/v1/campaigns/${target}/imports/${adoption.json<Import>().id}/confirm`,
      payload: { strategy: "SKIP", actions: {} },
    });
    await runDurableHandlers();

    const people = (await session.injectAs(ADOPTER, { method: "GET", url: `/api/v1/campaigns/${target}/npcs` })).json<{
      data: { id: string; assetId: string; name: string }[];
    }>().data;
    const copyOf = (name: string) => people.find((person) => person.name === name) as { id: string; assetId: string };
    const innkeeperCopy = (
      await session.injectAs(ADOPTER, { method: "GET", url: `/api/v1/campaigns/${target}/npcs/${copyOf("Test Wirt").id}` })
    ).json<{ description: string; relationships: { kind: string; person: { assetId: string } }[] }>();

    expect(people.map((person) => person.name).sort()).toEqual(["Test Freundin", "Test Wirt"]);
    expect(innkeeperCopy.description).toBe(
      `Kennt @[Test Freundin](npc:${copyOf("Test Freundin").assetId}), meidet Test Rivale und schreibt Test Autorin.`,
    );
    expect(innkeeperCopy.relationships).toEqual([
      expect.objectContaining({ kind: "FRIEND", person: expect.objectContaining({ assetId: copyOf("Test Freundin").assetId }) }),
    ]);
  });

  it("keeps the approved version listed while a new one is reviewed and after it is rejected", async () => {
    const source = await createCampaign(AUTHOR, "Test Quelle");
    const { innkeeper } = await harbourWithInnkeeper(source);
    const first = await publishApproved(source, { assetIds: [innkeeper.assetId] });

    // Free plan: one package.
    const second = await submit(AUTHOR, source, { assetIds: [innkeeper.assetId], title: "Test Noch eins" });
    expect(second.statusCode).toBe(409);
    expect(second.json()).toMatchObject({ error: { details: { reason: "packageLimit", limit: 1 } } });
    expect((await own()).usage).toEqual({ used: 1, limit: 1 });

    const sameLabel = await submit(AUTHOR, source, { packageId: first.id, assetIds: [innkeeper.assetId] });
    expect(sameLabel.json()).toMatchObject({ error: { details: { reason: "labelTaken" } } });

    const next = await submitted(AUTHOR, source, { packageId: first.id, assetIds: [innkeeper.assetId], label: "1.1", title: "Test Neuer Titel" });
    const pending = await submit(AUTHOR, source, { packageId: first.id, assetIds: [innkeeper.assetId], label: "1.2" });
    expect(pending.json()).toMatchObject({ error: { details: { reason: "versionPending" } } });

    await runDurableHandlers();
    const nextVersion = next.versions.find((version) => version.label === "1.1");
    await review().reject(nextVersion?.id as string, "Bitte Quellen nennen");
    await runDurableHandlers();

    expect(await browse()).toEqual([expect.objectContaining({ title: "Test Hafenpaket", versionLabel: "1.0" })]);
    const letters = await db.select().from(notifications).where(eq(notifications.kind, "MARKETPLACE_REJECTED"));
    expect(letters).toEqual([expect.objectContaining({ params: expect.objectContaining({ reason: "Bitte Quellen nennen", versionLabel: "1.1" }) })]);
    expect((await own()).data[0]?.versions.map((version) => [version.label, version.status])).toEqual([
      ["1.1", "REJECTED"],
      ["1.0", "APPROVED"],
    ]);

    // Revoking the only approval takes the package out of the marketplace.
    await review().revoke(first.versions[0]?.id as string, "Fremde Inhalte");
    expect(await browse()).toEqual([]);
  });

  it("keeps library entries for their author: no review, nobody else sees or adopts them, new versions offered as updates without a letter", async () => {
    const source = await createCampaign(AUTHOR, "Test Quelle");
    const { innkeeper } = await harbourWithInnkeeper(source);
    const entry = await submitted(AUTHOR, source, { visibility: "PRIVATE", assetIds: [innkeeper.assetId] });

    await runDurableHandlers();
    const built = (await own()).data[0] as OwnPackage & { visibility: string };

    expect(built).toMatchObject({ visibility: "PRIVATE", listed: true, versions: [{ label: "1.0", status: "APPROVED" }] });
    expect(await db.select().from(notifications)).toEqual([]);
    expect(await browse()).toEqual([]);
    expect(await browse(AUTHOR)).toEqual([]);
    expect((await session.injectAs(ADOPTER, { method: "GET", url: `/api/v1/marketplace/packages/${entry.id}` })).statusCode).toBe(404);
    const page = await session.injectAs(AUTHOR, { method: "GET", url: `/api/v1/marketplace/packages/${entry.id}` });
    expect(page.json()).toMatchObject({ visibility: "PRIVATE", own: true });

    const stranger = await createCampaign(ADOPTER, "Test Fremd");
    const refused = await session.injectAs(ADOPTER, {
      method: "POST",
      url: `/api/v1/campaigns/${stranger}/marketplace/adoptions`,
      payload: { packageId: entry.id },
    });
    expect(refused.statusCode).toBe(404);

    // Library entries count towards the account's storage, not the plan's package limit (Free: one).
    const builtBytes = built.versions[0]?.sizeBytes ?? 0;
    expect(builtBytes).toBeGreaterThan(0);
    expect((await own()).storage).toMatchObject({ libraryBytes: builtBytes, usedBytes: builtBytes, limitBytes: 10 * 1024 ** 3 });
    expect((await own()).usage).toEqual({ used: 0, limit: 1 });
    await submitted(AUTHOR, source, { visibility: "PRIVATE", assetIds: [innkeeper.assetId], title: "Test Zweiter Eintrag" });
    await runDurableHandlers();
    expect((await own()).usage.used).toBe(0);
    const turned = await submit(AUTHOR, source, { packageId: entry.id, visibility: "PUBLIC", assetIds: [innkeeper.assetId], label: "1.1" });
    expect(turned.json()).toMatchObject({ error: { details: { reason: "visibilityChanged" } } });

    // The Free plan's one campaign: the source is archived (versions still come from it).
    expect((await session.injectAs(AUTHOR, { method: "DELETE", url: `/api/v1/campaigns/${source}` })).statusCode).toBeLessThan(300);
    const target = await createCampaign(AUTHOR, "Test Ziel");
    const adoption = await session.injectAs(AUTHOR, {
      method: "POST",
      url: `/api/v1/campaigns/${target}/marketplace/adoptions`,
      payload: { packageId: entry.id },
    });
    expect(adoption.statusCode).toBe(202);
    await runDurableHandlers();
    await session.injectAs(AUTHOR, {
      method: "POST",
      url: `/api/v1/campaigns/${target}/imports/${adoption.json<Import>().id}/confirm`,
      payload: { strategy: "SKIP", actions: {} },
    });
    await runDurableHandlers();

    await submitted(AUTHOR, source, { packageId: entry.id, assetIds: [innkeeper.assetId], label: "1.1" });
    await runDurableHandlers();

    const updates = await session.injectAs(AUTHOR, { method: "GET", url: `/api/v1/campaigns/${target}/content-updates` });
    expect(updates.json()).toMatchObject({
      data: [{ source: { kind: "PACKAGE", id: entry.id, title: "Test Hafenpaket", library: true }, installed: { label: "1.0" }, available: { label: "1.1" } }],
    });
    // The author changed it themselves: offered in settings › Daten, without a letter.
    expect(await db.select().from(notifications)).toEqual([]);
    expect((await own()).data[0]?.adoptionCount).toBe(0);
  });

  it("reports, locks and deletes packages", async () => {
    const source = await createCampaign(AUTHOR, "Test Quelle");
    const { innkeeper } = await harbourWithInnkeeper(source);
    const published = await publishApproved(source, { assetIds: [innkeeper.assetId] });
    const reportUrl = `/api/v1/marketplace/packages/${published.id}/reports`;

    expect((await session.injectAs(ADOPTER, { method: "POST", url: reportUrl, payload: { reason: "SPAM", text: "Werbung" } })).statusCode).toBe(204);
    const again = await session.injectAs(ADOPTER, { method: "POST", url: reportUrl, payload: { reason: "OTHER" } });
    expect(again.json()).toMatchObject({ error: { details: { reason: "alreadyReported" } } });
    const ownReport = await session.injectAs(AUTHOR, { method: "POST", url: reportUrl, payload: { reason: "OTHER" } });
    expect(ownReport.json()).toMatchObject({ error: { details: { reason: "ownPackage" } } });
    const [report] = await db.select().from(marketplaceReports);
    expect(report).toMatchObject({ reason: "SPAM", text: "Werbung", packageId: published.id, packageTitle: published.title, resolvedAt: null });

    const reporterLetters = () =>
      db
        .select({ kind: notifications.kind, params: notifications.params })
        .from(notifications)
        .where(eq(notifications.userId, ID.adopter))
        .orderBy(notifications.createdAt);
    await runDurableHandlers();
    expect(await reporterLetters()).toEqual([
      { kind: "MARKETPLACE_REPORT_RECEIVED", params: { packageTitle: published.title, reason: "SPAM" } },
    ]);

    await review().setLocked(published.id, "Wird geprüft");
    expect(await browse()).toEqual([]);
    expect((await session.injectAs(ADOPTER, { method: "GET", url: `/api/v1/marketplace/packages/${published.id}` })).statusCode).toBe(404);
    await runDurableHandlers();
    expect(await db.select().from(notifications).where(eq(notifications.kind, "MARKETPLACE_LOCKED"))).toHaveLength(1);

    await review().setLocked(published.id, null);
    expect(await browse()).toHaveLength(1);
    await runDurableHandlers();
    expect(await db.select().from(notifications).where(eq(notifications.kind, "MARKETPLACE_LOCKED"))).toHaveLength(1);

    const files = await db
      .select({ storageKey: marketplacePackageVersions.storageKey })
      .from(marketplacePackageVersions)
      .where(eq(marketplacePackageVersions.packageId, published.id));
    const storage = appContainerOf(session.app).ports.storagePort;
    expect(files).toHaveLength(1);
    expect(await storage.exists(files[0]?.storageKey as string)).toBe(true);

    const url = `/api/v1/marketplace/packages/${published.id}`;
    expect((await session.injectAs(ADOPTER, { method: "DELETE", url })).statusCode).toBe(404);
    expect((await session.injectAs(AUTHOR, { method: "DELETE", url })).statusCode).toBe(204);
    expect(await browse()).toEqual([]);
    expect(await own()).toMatchObject({ data: [], usage: { used: 0 } });
    expect(await db.select().from(marketplacePackageVersions).where(eq(marketplacePackageVersions.packageId, published.id))).toEqual([]);
    expect(await db.select().from(marketplaceReports)).toEqual([
      expect.objectContaining({ id: report?.id, packageId: null, packageTitle: published.title }),
    ]);
    expect(await storage.exists(files[0]?.storageKey as string)).toBe(false);

    // Decided after the package went: the reporter learns it, with the ways to object.
    await review().decideReport(report!.id, "ACTION_TAKEN", "Gesperrt und gelöscht");
    await runDurableHandlers();
    expect((await reporterLetters())[1]).toEqual({
      kind: "MARKETPLACE_REPORT_DECIDED",
      params: { packageTitle: published.title, reason: "SPAM", decision: "ACTION_TAKEN", note: "Gesperrt und gelöscht" },
    });
    expect((await session.injectAs(AUTHOR, { method: "DELETE", url })).statusCode).toBe(404);

    // Its place is free again.
    await submitted(AUTHOR, source, { assetIds: [innkeeper.assetId], title: "Test Neues Paket" });
  });

  it("keeps decided reports one year without a measure and to the end of the third year after one", async () => {
    const source = await createCampaign(AUTHOR, "Test Quelle");
    const { innkeeper } = await harbourWithInnkeeper(source);
    const published = await publishApproved(source, { assetIds: [innkeeper.assetId] });
    const rows = await db
      .insert(marketplaceReports)
      .values([
        { packageId: published.id, packageTitle: "A", reporterId: ID.adopter, reason: "SPAM" },
        { packageId: published.id, packageTitle: "B", reporterId: ID.author, reason: "OTHER" },
        { packageId: published.id, packageTitle: "C", reporterId: null, reason: "BROKEN" },
      ])
      .returning();
    const decidedAt = new Date("2026-03-10T12:00:00Z");
    await review().decideReport(rows[0]!.id, "NO_ACTION", null, decidedAt);
    await review().decideReport(rows[1]!.id, "ACTION_TAKEN", null, decidedAt);
    const retention = appContainerOf(session.app).schedules.list().find((task) => task.name === "marketplace.reports.retention")!;
    const left = async () => (await db.select({ title: marketplaceReports.packageTitle }).from(marketplaceReports)).map(({ title }) => title).sort();

    await retention.run(new Date("2027-03-10T11:00:00Z"));
    expect(await left()).toEqual(["A", "B", "C"]);
    await retention.run(new Date("2027-03-10T13:00:00Z"));
    expect(await left()).toEqual(["B", "C"]);
    await retention.run(new Date("2029-12-31T12:00:00Z"));
    expect(await left()).toEqual(["B", "C"]);
    await retention.run(new Date("2030-01-01T12:00:00Z"));
    expect(await left()).toEqual(["C"]);
  });

  it("refuses library entries the account's storage can't hold, before and after building", async () => {
    const source = await createCampaign(AUTHOR, "Test Quelle");
    const { innkeeper } = await harbourWithInnkeeper(source);
    const fill = async (sizeBytes: number) =>
      db.insert(mediaFiles).values({
        campaignId: source,
        scope: "CAMPAIGN",
        storageKey: `media/${source}/fill-${sizeBytes}.bin`,
        originalName: "fill.bin",
        mimeType: "application/octet-stream",
        sizeBytes,
        sha256: "c".repeat(64),
        status: "READY",
        uploadedBy: ID.author,
      });
    const limitBytes = 10 * 1024 ** 3;

    // Room for less than the built file: it is built, then fails.
    await fill(limitBytes - 10);
    await submitted(AUTHOR, source, { visibility: "PRIVATE", assetIds: [innkeeper.assetId] });
    await runDurableHandlers();
    expect((await own()).data[0]?.versions).toEqual([expect.objectContaining({ status: "FAILED", failure: "storageFull" })]);
    expect((await own()).storage.libraryBytes).toBe(0);

    // Full: refused when saving.
    await fill(10);
    const refused = await submit(AUTHOR, source, { visibility: "PRIVATE", assetIds: [innkeeper.assetId], title: "Test Voll" });
    expect(refused.statusCode).toBe(413);
    expect(refused.json()).toMatchObject({
      error: { code: "STORAGE_QUOTA_EXCEEDED", details: { scope: "account", usedBytes: limitBytes, totalBytes: limitBytes } },
    });
  });

  it("tells the admin website about submissions, builds, reports and deletions at their commit", async () => {
    const changes: AdminChange[] = [];
    // Accounts' activity goes on the same channel; this test follows the review's.
    const listener = new AdminChangeListener(pool, createLogger({ level: "silent", pretty: false }), (change) => {
      if (change.resource === "marketplace") changes.push(change);
    });
    listener.start();
    const until = async (done: () => Promise<boolean> | boolean) => {
      for (let tries = 0; !(await done()); tries += 1) {
        if (tries > 100) throw new Error("Timed out waiting");
        await new Promise((resolve) => setTimeout(resolve, 20));
      }
    };
    const settled = async (count: number) => {
      await until(() => changes.length >= count);
      // Anything more would arrive right behind the expected ones.
      await new Promise((resolve) => setTimeout(resolve, 50));
      return changes.splice(0);
    };
    try {
      await until(async () => {
        const { rows } = await db.execute<{ listening: boolean }>(
          sql`select exists (select 1 from pg_stat_activity where datname = current_database() and query ilike 'listen admin_changes%') as listening`,
        );
        return Boolean(rows[0]?.listening);
      });
      const source = await createCampaign(AUTHOR, "Test Quelle");
      const { innkeeper } = await harbourWithInnkeeper(source);

      const created = await submitted(AUTHOR, source, { assetIds: [innkeeper.assetId] });
      expect(await settled(1)).toEqual([{ resource: "marketplace", packageId: created.id }]);
      await runDurableHandlers();
      expect(await settled(1)).toEqual([{ resource: "marketplace", packageId: created.id }]);

      await review().approve(created.versions[0]?.id as string);
      const reportUrl = `/api/v1/marketplace/packages/${created.id}/reports`;
      changes.splice(0);
      expect((await session.injectAs(ADOPTER, { method: "POST", url: reportUrl, payload: { reason: "SPAM" } })).statusCode).toBe(204);
      expect(await settled(1)).toEqual([{ resource: "marketplace", packageId: created.id }]);
      await session.injectAs(ADOPTER, { method: "POST", url: reportUrl, payload: { reason: "OTHER" } });
      expect((await session.injectAs(AUTHOR, { method: "DELETE", url: `/api/v1/marketplace/packages/${created.id}` })).statusCode).toBe(204);
      // The refused second report notified nothing: only the deletion follows.
      expect(await settled(1)).toEqual([{ resource: "marketplace", packageId: created.id }]);
    } finally {
      await listener.close();
    }
  });

  it("freezes a picture of the campaign as the cover, keeps it for the next version and drops a rejected one's", async () => {
    const source = await createCampaign(AUTHOR, "Test Quelle");
    const { innkeeper } = await harbourWithInnkeeper(source);
    const storage = appContainerOf(session.app).ports.storagePort;
    const picture = async (status: "READY" | "PENDING", withVariant: boolean) => {
      const [file] = await db
        .insert(mediaFiles)
        .values({
          campaignId: source,
          scope: "CAMPAIGN",
          storageKey: `media/${source}/${status}-${String(withVariant)}.png`,
          originalName: "hafen.png",
          mimeType: "image/png",
          sizeBytes: 4,
          sha256: "b".repeat(64),
          status,
          uploadedBy: ID.author,
        })
        .returning({ id: mediaFiles.id });
      const key = `media/${source}/${file!.id}-display.webp`;

      if (withVariant) {
        await db.insert(mediaVariants).values({ mediaId: file!.id, kind: "DISPLAY", storageKey: key, mimeType: "image/webp", status: "READY" });
        await storage.put({ key, stream: Readable.from(Buffer.from("webp-hafen")), contentType: "image/webp" });
      }
      return { id: file!.id, key };
    };
    const cover = await picture("READY", true);

    for (const unusable of [(await picture("READY", false)).id, (await picture("PENDING", true)).id, "b0000000-0000-4000-8000-00000000dead"]) {
      const refused = await submit(AUTHOR, source, { assetIds: [innkeeper.assetId], coverMediaId: unusable });

      expect(refused.json()).toMatchObject({ error: { details: { reason: "coverUnavailable" } } });
    }

    const published = await publishApproved(source, { assetIds: [innkeeper.assetId], coverMediaId: cover.id });
    // The picture leaves the campaign: the package keeps its own copy.
    await storage.delete(cover.key);
    const [listed] = await browse();

    expect(listed?.cover).toMatchObject({ url: expect.stringContaining("/api/v1/marketplace/covers/"), expiresInSeconds: expect.any(Number) });
    const delivered = await session.app.inject({ method: "GET", url: listed!.cover!.url });

    expect(delivered.statusCode).toBe(200);
    expect(delivered.headers["content-type"]).toBe("image/webp");
    expect(delivered.body).toBe("webp-hafen");
    expect((await session.app.inject({ method: "GET", url: `${listed!.cover!.url}x` })).statusCode).toBe(404);

    const next = await submitted(AUTHOR, source, { packageId: published.id, assetIds: [innkeeper.assetId], label: "1.1" });
    await runDurableHandlers();
    const versions = await db.select().from(marketplacePackageVersions).where(eq(marketplacePackageVersions.packageId, published.id));
    const kept = versions.find((version) => version.id === next.versions[0]?.id);

    expect(kept?.coverKey).toBe(`marketplace/${published.id}/${kept?.id}-cover.webp`);
    await review().reject(kept!.id, "Bitte Quellen nennen");
    const [rejected] = await db.select().from(marketplacePackageVersions).where(eq(marketplacePackageVersions.id, kept!.id));

    expect(rejected?.coverKey).toBeNull();
    expect((await browse())[0]?.cover).not.toBeNull();

    const without = await submitted(AUTHOR, source, { packageId: published.id, assetIds: [innkeeper.assetId], label: "1.2", coverMediaId: null });
    await runDurableHandlers();
    const [bare] = await db.select().from(marketplacePackageVersions).where(eq(marketplacePackageVersions.id, without.versions[0]!.id));

    expect(bare?.coverKey).toBeNull();
  });

  it("freezes the pictures of the content it holds in the author's order and names the viewer's campaigns holding it", async () => {
    const source = await createCampaign(AUTHOR, "Test Quelle");
    const { harbour, innkeeper } = await harbourWithInnkeeper(source);
    const storage = appContainerOf(session.app).ports.storagePort;
    const coverOf = async (assetId: string, body: string) => {
      const [file] = await db
        .insert(mediaFiles)
        .values({
          campaignId: source,
          scope: "CAMPAIGN",
          storageKey: `media/${source}/${body}.png`,
          originalName: `${body}.png`,
          mimeType: "image/png",
          sizeBytes: 4,
          sha256: "c".repeat(64),
          status: "READY",
          uploadedBy: ID.author,
        })
        .returning({ id: mediaFiles.id });
      const key = `media/${source}/${file!.id}-display.webp`;

      await db.insert(mediaVariants).values({ mediaId: file!.id, kind: "DISPLAY", storageKey: key, mimeType: "image/webp", status: "READY" });
      await storage.put({ key, stream: Readable.from(Buffer.from(body)), contentType: "image/webp" });
      await storage.put({ key: `media/${source}/${body}.png`, stream: Readable.from(Buffer.from("png")), contentType: "image/png" });
      const attached = await session.injectAs(AUTHOR, {
        method: "POST",
        url: `/api/v1/campaigns/${source}/assets/${assetId}/media`,
        payload: { mediaId: file!.id, role: "COVER", isPrimary: true, visibility: "WITH_ASSET", altText: body },
      });

      expect({ status: attached.statusCode, body: attached.json() }).toMatchObject({ status: 201 });
    };
    await coverOf(harbour.assetId, "webp-hafen");
    await coverOf(innkeeper.assetId, "webp-wirt");

    const published = await publishApproved(source, { assetIds: [innkeeper.assetId], pictureAssetIds: [innkeeper.assetId] });
    const target = await createCampaign(ADOPTER, "Test Ziel");
    await db.insert(contentInstalls).values({ campaignId: target, sourceKind: "PACKAGE", sourceId: published.id });
    const body = async (url: string) => (await session.app.inject({ method: "GET", url })).body;
    const [listed] = await browse();

    expect(listed?.usedIn).toEqual([{ id: target, slug: expect.any(String), name: "Test Ziel" }]);
    // Without a cover of its own, the card shows the first picture of its content.
    expect(await body(listed!.cover!.url)).toBe("webp-wirt");
    expect((await browse(AUTHOR))[0]?.usedIn).toEqual([]);

    const page = await session.injectAs(ADOPTER, { method: "GET", url: `/api/v1/marketplace/packages/${published.id}` });
    const pictures = page.json<{ pictures: { file: string; name: string; url: string }[] }>().pictures;

    expect(pictures.map((picture) => [picture.file, picture.name])).toEqual([
      ["npcs", "Test Wirt"],
      ["locations", "Test Hafen"],
    ]);
    expect(await Promise.all(pictures.map((picture) => body(picture.url)))).toEqual(["webp-wirt", "webp-hafen"]);
  });

  it("lets only the game master publish from a campaign", async () => {
    const source = await createCampaign(AUTHOR, "Test Quelle");
    const { innkeeper } = await harbourWithInnkeeper(source);

    expect((await submit(ADOPTER, source, { assetIds: [innkeeper.assetId] })).statusCode).toBe(404);
    expect((await submit(AUTHOR, source, { kind: "CAMPAIGN", assetIds: [innkeeper.assetId] })).statusCode).toBe(400);
  });

  it("names official content a package uses instead of carrying it; the adopting campaign takes its own copy", async () => {
    const created = await globalContent(session.app).create(ADMIN, "FEATURE", {
      name: "Zähigkeit",
      code: "toughness",
      featureType: "PASSIVE",
      rulesetPolicy: "RESTRICTED",
      rulesetIds: [ID.ruleset],
    });
    expect(created.statusCode).toBe(201);

    const source = await createCampaign(AUTHOR, "Test Quelle", true);
    await runDurableHandlers();
    const copyIn = async (as: TestActor, campaignId: string) =>
      (await session.injectAs(as, { method: "GET", url: `/api/v1/campaigns/${campaignId}/catalog/features` })).json<{
        data: { assetId: string; code: string }[];
      }>().data.find((feature) => feature.code === "toughness")?.assetId as string;
    const better = await createIn<{ assetId: string }>(AUTHOR, source, "features", {
      name: "Test Große Zähigkeit",
      featureType: "PASSIVE",
      supersedes: [{ targetAssetId: await copyIn(AUTHOR, source), mode: "UPGRADE" }],
    });

    const selection = await session.injectAs(AUTHOR, {
      method: "POST",
      url: `/api/v1/campaigns/${source}/marketplace/selection`,
      payload: { assetIds: [better.assetId] },
    });
    expect(selection.json()).toMatchObject({
      included: [expect.objectContaining({ assetId: better.assetId })],
      official: [expect.objectContaining({ title: "Zähigkeit", file: "features" })],
    });

    const published = await publishApproved(source, { assetIds: [better.assetId], title: "Test Regeln" });
    const target = await createCampaign(ADOPTER, "Test Ziel", true);
    await runDurableHandlers();
    const started = (
      await session.injectAs(ADOPTER, {
        method: "POST",
        url: `/api/v1/campaigns/${target}/marketplace/adoptions`,
        payload: { packageId: published.id },
      })
    ).json<Import>();

    await runDurableHandlers();
    await session.injectAs(ADOPTER, {
      method: "POST",
      url: `/api/v1/campaigns/${target}/imports/${started.id}/confirm`,
      payload: { strategy: "SKIP", actions: {} },
    });
    await runDurableHandlers();
    expect((await importOf(started.id)).status).toBe("DONE");

    const list = (await session.injectAs(ADOPTER, { method: "GET", url: `/api/v1/campaigns/${target}/catalog/features` })).json<{
      data: { id: string; code: string }[];
    }>().data;
    // Only the official copy and the adopted feature: the package brought no second "toughness".
    expect(list.map((feature) => feature.code).sort()).toEqual(["test-gro-e-zahigkeit", "toughness"].sort());
    const adopted = list.find((feature) => feature.code !== "toughness") as { id: string };
    const detail = await session.injectAs(ADOPTER, { method: "GET", url: `/api/v1/campaigns/${target}/catalog/features/${adopted.id}` });

    expect(detail.json()).toMatchObject({ supersedes: [{ targetAssetId: await copyIn(ADOPTER, target) }] });
  });

  it("adopts a campaign package as a new campaign without the game's state", async () => {
    const source = await createCampaign(AUTHOR, "Test Ganze Kampagne");
    await harbourWithInnkeeper(source);
    await createIn(AUTHOR, source, "chronicle", { text: "Die Gruppe erreicht den Hafen." });

    const published = await publishApproved(source, { kind: "CAMPAIGN", title: "Test Kampagnenpaket" });
    const files = published.versions[0]?.contents?.map((entry) => entry.file) ?? [];

    expect(files).toEqual(expect.arrayContaining(["locations", "npcs"]));
    const [version] = await db.select().from(marketplacePackageVersions).where(eq(marketplacePackageVersions.packageId, published.id));
    expect(version?.counts).not.toHaveProperty("chronicle-entries");

    const started = await session.injectAs(ADOPTER, { method: "POST", url: `/api/v1/marketplace/packages/${published.id}/adoptions` });
    expect(started.statusCode).toBe(202);
    const job = started.json<Import>();

    expect(job).toMatchObject({ campaignId: null, contentType: "campaign" });
    await runDurableHandlers();
    expect((await importOf(job.id)).status).toBe("CHECKED");
    const confirmed = await session.injectAs(ADOPTER, {
      method: "POST",
      url: `/api/v1/me/campaign-imports/${job.id}/confirm`,
      payload: { name: "Test Übernommen", rulesetId: ID.ruleset },
    });

    expect(confirmed.statusCode).toBe(202);
    await runDurableHandlers();
    const done = await importOf(job.id);

    expect(done.status).toBe("DONE");
    const campaignId = done.campaignId as string;
    const places = (await session.injectAs(ADOPTER, { method: "GET", url: `/api/v1/campaigns/${campaignId}/locations` })).json<{
      data: { name: string }[];
    }>().data;
    const chronicle = (await session.injectAs(ADOPTER, { method: "GET", url: `/api/v1/campaigns/${campaignId}/chronicle` })).json<{
      data: unknown[];
    }>().data;

    expect(places.map((place) => place.name)).toEqual(["Test Hafen"]);
    expect(chronicle).toEqual([]);

    // A campaign package doesn't go into a campaign.
    const intoCampaign = await session.injectAs(ADOPTER, {
      method: "POST",
      url: `/api/v1/campaigns/${campaignId}/marketplace/adoptions`,
      payload: { packageId: published.id },
    });
    expect(intoCampaign.json()).toMatchObject({ error: { details: { reason: "packageKind" } } });
  });
});
