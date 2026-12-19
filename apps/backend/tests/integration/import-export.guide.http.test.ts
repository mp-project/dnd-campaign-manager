import { eq, inArray } from "drizzle-orm";
import { ZipFile } from "yazl";
import { z } from "zod";

import { createDrizzleDb, createPgPool } from "#core/db/pool";
import {
  assetMedia,
  backgrounds,
  characters,
  encounters,
  eventOutbox,
  items,
  locations,
  mediaFiles,
  monsters,
  npcs,
  quests,
  spells,
  storylines,
  storylineSectionPositions,
  storylineSections,
} from "#core/db/schema";
import type { DomainEvent } from "#core/events/DomainEvent";
import { InMemoryStorage } from "#core/storage/inMemoryStorage";
import { appContainerOf } from "#src/app";
import { IMPORT_EXPORT_MODULE_DEPENDENCIES, type ImportExportModuleDependencies } from "#src/modules/import-export/index";
import { EXAMPLE_ADVENTURE } from "#src/modules/import-export/imports/exampleAdventure";
import { EXAMPLE_CAMPAIGN } from "#src/modules/import-export/imports/exampleCampaign";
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

const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64");

/** A second of silence. */
const WAV = Buffer.concat([
  Buffer.from("RIFF"), uint32(36 + 8000), Buffer.from("WAVEfmt "), uint32(16), Buffer.from([1, 0, 1, 0]),
  uint32(8000), uint32(8000), Buffer.from([1, 0, 8, 0]), Buffer.from("data"), uint32(8000), Buffer.alloc(8000, 128),
]);

function uint32(value: number): Buffer {
  const bytes = Buffer.alloc(4);

  bytes.writeUInt32LE(value);
  return bytes;
}

async function zipOf(json: Record<string, unknown>, files: Record<string, Buffer>): Promise<Buffer> {
  const zip = new ZipFile();

  for (const [path, value] of Object.entries(json)) zip.addBuffer(Buffer.from(JSON.stringify(value)), path);
  for (const [path, bytes] of Object.entries(files)) zip.addBuffer(bytes, path);
  zip.end();
  const chunks: Buffer[] = [];

  for await (const chunk of zip.outputStream) chunks.push(chunk as Buffer);
  return Buffer.concat(chunks);
}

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

  /** Announces, sends and completes a JSON file (a buffer: a ZIP file); answers the checked import. */
  async function upload(value: unknown, contentType: string): Promise<ImportAnswer> {
    const zipped = Buffer.isBuffer(value);
    const file = zipped ? value : Buffer.from(JSON.stringify(value));
    const created = await session.injectAs(FOREIGN_GM, {
      method: "POST",
      url: importsUrl,
      payload: { contentType, fileName: zipped ? "abenteuer.zip" : "abenteuer.json", mimeType: zipped ? "application/zip" : "application/json", sizeBytes: file.length },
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

  type CampaignImportAnswer = {
    campaignId: string;
    status: string;
    result: { entries: unknown[]; files: { file: string; written: number; skipped: number; failed: number }[]; mediaFiles: number };
  };

  /** Imports a ZIP file as a new campaign of its own account; answers the finished import. */
  async function importCampaign(file: Buffer): Promise<CampaignImportAnswer> {
    const url = "/api/v1/me/campaign-imports";
    const owner: TestActor = { actorId: ID.editor, systemRole: "USER" };
    const created = await session.injectAs(owner, { method: "POST", url, payload: { fileName: "beispiel.zip", mimeType: "application/zip", sizeBytes: file.length } });
    const { id } = created.json<ImportAnswer>();

    await session.injectAs(owner, { method: "PUT", url: `${url}/${id}/parts/1`, headers: { "content-type": "application/octet-stream" }, payload: file });
    await session.injectAs(owner, { method: "POST", url: `${url}/${id}/complete` });
    await runDurableHandlers();
    const confirmed = await session.injectAs(owner, { method: "POST", url: `${url}/${id}/confirm`, payload: { name: "Test Beispiel", rulesetId: ID.ruleset } });

    expect(confirmed.statusCode).toBe(202);
    await runDurableHandlers();
    return (await session.injectAs(owner, { method: "GET", url: `${url}/${id}` })).json<CampaignImportAnswer>();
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
    expect(kind("locations")?.schema).toMatchObject({
      properties: { media: { items: { properties: { role: { enum: expect.arrayContaining(["COVER", "MAP"]) } }, required: ["mediaId", "role"] } } },
    });
    expect(guide.media.schema).toMatchObject({ required: ["id", "file", "mimeType"] });
    expect(kind("quests")?.references).toEqual(
      expect.arrayContaining([
        { path: "giverAssetId", names: "ASSET", types: ["NPC", "FACTION"] },
        { path: "rewards.reputation[].subjectAssetId", names: "ASSET", types: ["FACTION", "NPC", "LOCATION"] },
      ]),
    );
    expect(kind("locations")?.references).toEqual(expect.arrayContaining([{ path: "parentId", names: "ROW", types: ["LOCATION"] }]));
  });

  it("imports a hand-written ZIP file with a picture, as the guide describes it", async () => {
    const { imports } = appContainerOf(session.app).dependencies.require<ImportExportModuleDependencies>(IMPORT_EXPORT_MODULE_DEPENDENCIES);
    const { format, formatVersion, media } = importGuideOf(imports);
    const file = await zipOf(
      {
        "manifest.json": { format, formatVersion },
        [`data/${media.dataFile}.json`]: [media.example.file],
        "data/locations.json": [
          { id: "ort-a", asset: { title: "Ort mit Bild" }, type: "CITY", media: [{ ...media.example.assignment, crop: { x: 0, y: 0, width: 0.5 } }] },
          { id: "ort-b", asset: { title: "Ort ohne Datei" }, type: "CITY", media: [{ ...media.example.assignment, mediaId: "fehlt" }] },
        ],
      },
      { [media.example.file.file as string]: PNG },
    );
    const checked = await upload(file, "locations");

    expect(checked.preview?.entries).toEqual([
      expect.objectContaining({ name: "Ort mit Bild", issues: [], mediaFiles: 1 }),
      expect.objectContaining({ name: "Ort ohne Datei", issues: [{ path: "media", code: "MEDIA_MISSING" }], mediaFiles: 0 }),
    ]);
    const done = await confirm(checked.id, "SKIP");

    expect(done.status).toBe("DONE");
    const assetId = done.result?.entries.find((entry) => entry.name === "Ort mit Bild")?.assetId ?? "";
    const [row] = await db
      .select()
      .from(assetMedia)
      .innerJoin(mediaFiles, eq(mediaFiles.id, assetMedia.mediaId))
      .where(eq(assetMedia.assetId, assetId));

    expect(row?.asset_media).toMatchObject({ role: "COVER", visibility: "WITH_ASSET", altText: "Beispielbild", crop: { x: 0, y: 0, width: 0.5 } });
    expect(row?.media_files).toMatchObject({ originalName: "bild-1.png", mimeType: "image/png" });
  });

  it("describes every file of a whole campaign, with an example that fits each schema", () => {
    const { imports } = appContainerOf(session.app).dependencies.require<ImportExportModuleDependencies>(IMPORT_EXPORT_MODULE_DEPENDENCIES);
    const guide = importGuideOf(imports);
    const described = [...guide.kinds, ...guide.campaign.files];
    const readable = [...imports.types(), ...imports.campaignParts()].map((definition) => definition.file);

    expect(described.map((file) => file.contentType).sort()).toEqual([...readable].sort());
    expect([...guide.campaign.order].sort()).toEqual([...readable].sort());
    for (const { contentType, schema } of described) {
      const result = z.array(z.fromJSONSchema(schema as never)).min(1).safeParse(guide.campaign.example.files[contentType]);

      expect({ contentType, issues: result.success ? [] : result.error.issues }).toEqual({ contentType, issues: [] });
    }
    const references = (file: string) => guide.campaign.files.find((candidate) => candidate.contentType === file)?.references;

    expect(references("storyline-sections")).toEqual(expect.arrayContaining([{ path: "storylineId", names: "ROW", types: [], file: "storylines" }]));
    expect(references("storylines")).toEqual(
      expect.arrayContaining([{ path: "connections[].fromSectionId", names: "ROW", types: [], file: "storyline-sections" }]),
    );
  });

  it("says which place may lie in which, and which metadata each relation needs", () => {
    const { imports } = appContainerOf(session.app).dependencies.require<ImportExportModuleDependencies>(IMPORT_EXPORT_MODULE_DEPENDENCIES);
    const guide = importGuideOf(imports);
    const places = guide.kinds.find((kind) => kind.contentType === "locations")?.schema as { properties: { parentId: { description: string } } };
    const links = z.fromJSONSchema(guide.campaign.files.find((file) => file.contentType === "asset-links")?.schema as never);
    const alliance = { sourceAssetId: "a", targetAssetId: "b", relationType: "FACTION_RELATIONSHIP" };

    expect(places.properties.parentId.description).toContain("DISTRICT 4");
    expect(links.safeParse({ ...alliance, metadata: {} }).success).toBe(false);
    expect(links.safeParse({ ...alliance, metadata: { kind: "ALLIED" } }).success).toBe(true);
  });

  it("keeps a place whose parent can't hold it, without the parent and with a note", async () => {
    const records = [
      { id: "ort-viertel", asset: { title: "Viertel" }, type: "DISTRICT" },
      { id: "ort-brunnen", asset: { title: "Brunnen" }, type: "DISTRICT", parentId: "ort-viertel" },
    ];
    const checked = await upload({ format: "questaria.campaign-export", formatVersion: 1, files: { locations: records } }, "locations");
    const note = { name: "Brunnen", issues: [{ path: "parentId", code: "REFERENCE_MISFIT" }] };

    expect(checked.preview?.entries[1]).toMatchObject(note);
    expect((await confirm(checked.id, "SKIP")).result?.entries[1]).toMatchObject({ ...note, outcome: "CREATED" });
  });

  it("lists what a whole campaign could not keep: refused links with their field, places without their parent", async () => {
    const faction = (id: string, title: string) => ({ id, asset: { title }, type: "GUILD" });
    const file = await zipOf(
      {
        "manifest.json": { ...EXAMPLE_CAMPAIGN.manifest, format: "questaria.campaign-export", formatVersion: 1 },
        "data/locations.json": [
          { id: "ort-hoehle", asset: { title: "Höhle" }, type: "CAVE" },
          { id: "ort-grotte", asset: { title: "Grotte" }, type: "CAVE", parentId: "ort-hoehle" },
        ],
        "data/factions.json": [faction("bund-a", "Bund A"), faction("bund-b", "Bund B")],
        "data/asset-links.json": [{ sourceAssetId: "bund-a", targetAssetId: "bund-b", relationType: "FACTION_RELATIONSHIP", metadata: {} }],
      },
      {},
    );
    const done = await importCampaign(file);

    expect(done.result.entries).toEqual([
      expect.objectContaining({
        file: "asset-links",
        name: "Bund A → Bund B",
        outcome: "FAILED",
        error: { code: "VALIDATION_ERROR", reason: null },
        issues: [{ path: "metadata.kind", code: "INVALID" }],
      }),
      expect.objectContaining({ file: "locations", name: "Grotte", outcome: "CREATED", issues: [{ path: "parentId", code: "REFERENCE_MISFIT" }] }),
    ]);
  });

  it(
    "imports the example campaign whole: every record of every file is written, with nothing missing",
    async () => {
      const { imports } = appContainerOf(session.app).dependencies.require<ImportExportModuleDependencies>(IMPORT_EXPORT_MODULE_DEPENDENCIES);
      const { manifest, files } = importGuideOf(imports).campaign.example;
      const file = await zipOf(
        { "manifest.json": manifest, ...Object.fromEntries(Object.entries(files).map(([name, records]) => [`data/${name}.json`, records])) },
        { "media/bild-1.png": PNG, "media/klang-1.wav": WAV },
      );
      const done = await importCampaign(file);
      const { campaignId } = done;

      expect({ status: done.status, entries: done.result.entries, mediaFiles: done.result.mediaFiles }).toEqual({ status: "DONE", entries: [], mediaFiles: 2 });
      const written = Object.entries(EXAMPLE_CAMPAIGN.files)
        .filter(([name]) => name !== "media-files")
        .map(([name, records]) => ({ file: name, written: records.length, skipped: 0, failed: 0 }));

      expect([...done.result.files].sort((one, other) => one.file.localeCompare(other.file))).toEqual(
        written.sort((one, other) => one.file.localeCompare(other.file)),
      );

      const scenes = await db.select().from(storylineSections).where(eq(storylineSections.campaignId, campaignId));
      const storyline = (await db.select().from(storylines).where(eq(storylines.campaignId, campaignId))).find((row) => row.structure === "BRANCHING");
      const sceneIds = new Set(scenes.map((scene) => scene.id));
      const ways = storyline?.connections as { fromSectionId: string; toSectionId: string }[];

      expect(ways).toHaveLength(4);
      expect(ways.every((way) => sceneIds.has(way.fromSectionId) && sceneIds.has(way.toSectionId))).toBe(true);
      const places = await db.select().from(storylineSectionPositions).where(eq(storylineSectionPositions.campaignId, campaignId));

      expect(places).toHaveLength(8);
      expect(places.find((place) => place.view === "BOARD" && place.sectionId === scenes.find((scene) => scene.kind === "SIDE")?.id)).toMatchObject({ x: 780, y: 588 });
      const [character] = await db.select().from(characters).where(eq(characters.campaignId, campaignId));

      expect(character).toMatchObject({ experience: 150, species: { variantAssetIds: [expect.any(String)] }, classes: [expect.objectContaining({ level: 1 })] });
    },
    WHOLE_IMPORT_MS * 2,
  );

  it("refuses a file whose entries share an id", async () => {
    const records = [
      { id: "ort-a", asset: { title: "A" }, type: "CITY" },
      { id: "ort-a", asset: { title: "B" }, type: "CITY" },
    ];
    const checked = await upload({ format: "questaria.campaign-export", formatVersion: 1, files: { locations: records } }, "locations");

    expect(checked).toMatchObject({ status: "FAILED", failure: "ids" });
  });
});
