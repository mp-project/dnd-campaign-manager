import { eq, inArray } from "drizzle-orm";

import { createDrizzleDb, createPgPool } from "#core/db/pool";
import { backgrounds, encounters, eventOutbox, items, locations, monsters, npcs, quests, spells } from "#core/db/schema";
import type { DomainEvent } from "#core/events/DomainEvent";
import { InMemoryStorage } from "#core/storage/inMemoryStorage";
import { appContainerOf } from "#src/app";
import { IMPORT_EXPORT_MODULE_DEPENDENCIES, type ImportExportModuleDependencies } from "#src/modules/import-export/index";
import { EXAMPLE_ADVENTURE } from "#src/modules/import-export/imports/exampleAdventure";
import { importGuideOf } from "#src/modules/import-export/imports/importGuide";
import { buildTestApp, type TestActor } from "#test/helpers/buildTestApp";
import { FULL_CAMPAIGN_IDS as ID, seedFullCampaign } from "#test/helpers/fullCampaign";

const TEST_DB_URL =
  process.env.TEST_DATABASE_URL ??
  "postgres://postgres:postgres@127.0.0.1:5321/dnd_campaign_manager_test";

const FOREIGN_GM: TestActor = { actorId: ID.foreignGm, systemRole: "USER" };

/** Imports that check and write every kind of the adventure. */
const WHOLE_IMPORT_MS = 30_000;

const importsUrl = `/api/v1/campaigns/${ID.foreignCampaign}/imports`;

type Issue = { path: string; code: string };
type ImportAnswer = {
  id: string;
  status: string;
  failure: string | null;
  preview: { entries: { key: string; file?: string; name: string; status: string; issues: Issue[]; invalid: boolean }[] } | null;
  result: { entries: { file?: string; name: string; outcome: string; assetId: string | null; issues: Issue[]; error: unknown }[] } | null;
};

describe("import guide and imports of several kinds", () => {
  const pool = createPgPool(TEST_DB_URL);
  const db = createDrizzleDb(pool);
  const storage = new InMemoryStorage();
  let session: ReturnType<typeof buildTestApp>;

  async function runDurableHandlers(): Promise<void> {
    const bus = appContainerOf(session.app).ports.eventBus;

    for (const row of await db.select().from(eventOutbox)) {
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
    await db.delete(eventOutbox);
  }

  async function getImport(id: string): Promise<ImportAnswer> {
    const response = await session.injectAs(FOREIGN_GM, { method: "GET", url: `${importsUrl}/${id}` });

    expect(response.statusCode).toBe(200);
    return response.json<ImportAnswer>();
  }

  /** Announces, sends and completes a JSON file; answers the checked import. */
  async function upload(value: unknown, contentType: string): Promise<ImportAnswer> {
    const file = Buffer.from(JSON.stringify(value));
    const created = await session.injectAs(FOREIGN_GM, {
      method: "POST",
      url: importsUrl,
      payload: { contentType, fileName: "abenteuer.json", mimeType: "application/json", sizeBytes: file.length },
    });

    expect(created.statusCode).toBe(201);
    const { id } = created.json<ImportAnswer>();
    const sent = await session.injectAs(FOREIGN_GM, {
      method: "PUT",
      url: `${importsUrl}/${id}/parts/1`,
      headers: { "content-type": "application/octet-stream" },
      payload: file,
    });

    expect(sent.statusCode).toBe(200);
    expect((await session.injectAs(FOREIGN_GM, { method: "POST", url: `${importsUrl}/${id}/complete` })).statusCode).toBe(202);
    await runDurableHandlers();
    return getImport(id);
  }

  async function confirm(id: string, strategy: string): Promise<ImportAnswer> {
    const response = await session.injectAs(FOREIGN_GM, { method: "POST", url: `${importsUrl}/${id}/confirm`, payload: { strategy, actions: {} } });

    expect(response.statusCode).toBe(202);
    await runDurableHandlers();
    return getImport(id);
  }

  const template = async (contentType: string) => {
    const response = await session.injectAs(FOREIGN_GM, { method: "GET", url: `${importsUrl}/templates/${contentType}` });

    expect(response.statusCode).toBe(200);
    return response.json<{ files: Record<string, unknown[]> }>();
  };

  beforeAll(async () => {
    session = buildTestApp({ publicPorts: { storagePort: storage } });
    await session.app.ready();
  });

  beforeEach(async () => {
    storage.clear();
    await seedFullCampaign(db);
  });

  afterAll(async () => {
    await session.app.close();
    await pool.end();
  });

  it(
    "imports the whole example adventure in one file, every kind naming the others by its own ids",
    async () => {
      const checked = await upload(await template("content"), "content");

      expect(checked.status).toBe("CHECKED");
      const entryCount = Object.values(EXAMPLE_ADVENTURE.files).reduce((sum, records) => sum + records.length, 0);

      expect(checked.preview?.entries).toHaveLength(entryCount);
      // Every kind is there and every name holds: nothing new is missing or refused.
      expect(checked.preview?.entries.filter((entry) => entry.status !== "NEW" || entry.issues.length > 0)).toEqual([]);
      expect(new Set(checked.preview?.entries.map((entry) => entry.file))).toEqual(new Set(Object.keys(EXAMPLE_ADVENTURE.files)));

      const done = await confirm(checked.id, "SKIP");

      expect(done.status).toBe("DONE");
      expect(done.result?.entries.filter((entry) => entry.outcome !== "CREATED" || entry.issues.length > 0)).toEqual([]);
      const assetOf = (name: string) => done.result?.entries.find((entry) => entry.name === name)?.assetId ?? "";

      const [cellar] = await db.select().from(locations).where(eq(locations.assetId, assetOf("Keller des Leuchtturms")));
      const [tower] = await db.select().from(locations).where(eq(locations.assetId, assetOf("Der alte Leuchtturm")));
      const [city] = await db.select().from(locations).where(eq(locations.assetId, assetOf("Silberhafen")));

      expect(cellar?.parentId).toBe(tower?.id);
      expect(city?.connections).toEqual([expect.objectContaining({ targetId: tower?.id })]);

      const [quest] = await db.select().from(quests).where(eq(quests.assetId, assetOf("Das erloschene Licht")));

      expect(quest).toMatchObject({
        giverAssetId: assetOf("Hauptmann Edric Varn"),
        locationAssetId: assetOf("Der alte Leuchtturm"),
        items: [{ itemAssetId: assetOf("Laterne des Leuchtfeuers"), role: "FOUND" }],
      });
      expect((quest?.rewards as { reputation: unknown }).reputation).toEqual([expect.objectContaining({ subjectAssetId: assetOf("Der Nebelbund") })]);

      const [encounter] = await db.select().from(encounters).where(eq(encounters.assetId, assetOf("Hinterhalt im Keller")));

      expect(encounter?.monsters).toEqual([{ monsterAssetId: assetOf("Nebelgeist"), count: 2 }]);
      expect(encounter?.npcs).toEqual([{ npcAssetId: assetOf("Silas"), side: "ENEMY" }]);

      const [silas] = await db.select().from(npcs).where(eq(npcs.assetId, assetOf("Silas")));

      expect(silas?.locationAssetId).toBe(assetOf("Keller des Leuchtturms"));
      const [monster] = await db.select().from(monsters).where(eq(monsters.assetId, assetOf("Nebelgeist")));

      expect((monster?.loot as { items: unknown }).items).toEqual([expect.objectContaining({ itemAssetId: assetOf("Leuchtende Scherbe") })]);
      const [spell] = await db.select().from(spells).where(eq(spells.assetId, assetOf("Bannlicht")));
      const [lantern] = await db.select().from(items).where(eq(items.assetId, assetOf("Laterne des Leuchtfeuers")));
      const [background] = await db.select().from(backgrounds).where(eq(backgrounds.assetId, assetOf("Leuchtturmwärter")));

      expect(spell?.spellListIds).toEqual([assetOf("Lieder der Leuchtturmwärter")]);
      expect(lantern?.spells).toEqual([expect.objectContaining({ spellAssetId: assetOf("Bannlicht") })]);
      expect(background?.featGrants).toEqual([expect.objectContaining({ featAssetId: assetOf("Nachtwache") })]);

      // Again: every entry is now a duplicate of what the first import made, found by its origin.
      const again = await upload(await template("content"), "content");

      expect(again.preview?.entries.every((entry) => entry.status === "DUPLICATE")).toBe(true);
      const skipped = await confirm(again.id, "SKIP");

      expect(skipped.result?.entries.every((entry) => entry.outcome === "SKIPPED")).toBe(true);
      expect(await db.select().from(quests).where(inArray(quests.campaignId, [ID.foreignCampaign]))).toHaveLength(1);
    },
    WHOLE_IMPORT_MS,
  );

  it("offers each kind's part of the adventure as its template; alone it only misses what other kinds bring", async () => {
    const { imports } = appContainerOf(session.app).dependencies.require<ImportExportModuleDependencies>(IMPORT_EXPORT_MODULE_DEPENDENCIES);

    for (const definition of imports.ownTypes()) {
      const file = await template(definition.file);

      expect({ file: definition.file, records: file.files[definition.file] }).toEqual({
        file: definition.file,
        records: EXAMPLE_ADVENTURE.files[definition.file],
      });
    }

    const checked = await upload(await template("quests"), "quests");

    expect(checked.preview?.entries).toEqual([
      expect.objectContaining({
        name: "Das erloschene Licht",
        invalid: false,
        issues: expect.arrayContaining([{ path: "giverAssetId", code: "REFERENCE_MISSING" }]),
      }),
    ]);
  });

  it("describes every kind: a record schema with the file's own fields, the fields naming content and the example", () => {
    const { imports } = appContainerOf(session.app).dependencies.require<ImportExportModuleDependencies>(IMPORT_EXPORT_MODULE_DEPENDENCIES);
    const guide = importGuideOf(imports);
    const kind = (contentType: string) => guide.kinds.find((candidate) => candidate.contentType === contentType);

    expect(guide.kinds.map((candidate) => candidate.contentType).sort()).toEqual(imports.ownTypes().map((definition) => definition.file).sort());
    for (const candidate of guide.kinds) {
      expect({ kind: candidate.contentType, examples: candidate.example.length > 0 }).toEqual({ kind: candidate.contentType, examples: true });
      expect(JSON.stringify(candidate.schema)).not.toContain('"format":"uuid"');
    }
    expect(kind("locations")?.schema).toMatchObject({ required: expect.arrayContaining(["id", "asset", "type"]) });
    expect(kind("locations")?.schema.properties).not.toHaveProperty("name");
    expect(kind("quests")?.references).toEqual(
      expect.arrayContaining([
        { path: "giverAssetId", names: "ASSET", types: ["NPC", "FACTION"] },
        { path: "rewards.reputation[].subjectAssetId", names: "ASSET", types: ["FACTION", "NPC", "LOCATION"] },
      ]),
    );
    expect(kind("locations")?.references).toEqual(expect.arrayContaining([{ path: "parentId", names: "ROW", types: ["LOCATION"] }]));
  });

  it("refuses a file whose entries share an id", async () => {
    const records = [
      { id: "ort-a", asset: { title: "A" }, type: "CITY" },
      { id: "ort-a", asset: { title: "B" }, type: "CITY" },
    ];
    const checked = await upload({ format: "questaria.campaign-export", formatVersion: 1, files: { locations: records } }, "locations");

    expect(checked).toMatchObject({ status: "FAILED", failure: "ids" });
  });
});
