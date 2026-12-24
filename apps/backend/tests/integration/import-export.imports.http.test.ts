import { Readable } from "node:stream";

import { and, eq, isNull } from "drizzle-orm";

import { createDrizzleDb, createPgPool } from "#core/db/pool";
import {
  actors,
  assetFamilies,
  assetMedia,
  assetOrigins,
  assetTranslations,
  assetRulesets,
  assets,
  assetTags,
  campaignExports,
  encounters,
  campaignImportJournal,
  campaignImports,
  eventOutbox,
  feats,
  items,
  locations,
  mediaFiles,
  monsters,
  spellLists,
  spells,
  tags,
} from "#core/db/schema";
import type { DomainEvent } from "#core/events/DomainEvent";
import { InMemoryStorage } from "#core/storage/inMemoryStorage";
import { appContainerOf } from "#src/app";
import {
  IMPORT_EXPORT_MODULE_DEPENDENCIES,
  isExportId,
  type ImportExportModuleDependencies,
} from "#src/modules/import-export/index";
import { buildTestApp, type TestActor } from "#test/helpers/buildTestApp";
import { FULL_CAMPAIGN_IDS as ID, seedFullCampaign } from "#test/helpers/fullCampaign";

const TEST_DB_URL =
  process.env.TEST_DATABASE_URL ??
  "postgres://postgres:postgres@127.0.0.1:5321/dnd_campaign_manager_test";

const GM: TestActor = { actorId: ID.gm, systemRole: "USER" };
const EDITOR: TestActor = { actorId: ID.editor, systemRole: "USER" };
const PLAYER: TestActor = { actorId: ID.player, systemRole: "USER" };
const FOREIGN_GM: TestActor = { actorId: ID.foreignGm, systemRole: "USER" };

/** Tests running several imports in a row: each one uploads, checks and writes. */
const SEVERAL_IMPORTS_MS = 30_000;

const importsUrl = (campaignId: string) => `/api/v1/campaigns/${campaignId}/imports`;

/** The smallest PNG there is: one transparent pixel. */
const PIXEL_PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==",
  "base64",
);
const PICTURE = { media: "f2000000-0000-4000-8000-000000000001", assignment: "f2000000-0000-4000-8000-000000000002" };

type ImportAnswer = {
  id: string;
  status: string;
  partSizeBytes: number;
  preview: {
    entries: {
      key: string;
      name: string;
      status: string;
      match: { assetId: string; by: string } | null;
      issues: { path: string; code: string }[];
      invalid: boolean;
      mediaFiles: number;
    }[];
  } | null;
  result: { entries: { key: string; name: string; outcome: string; assetId: string | null; issues: { path: string; code: string }[] }[]; mediaFiles: number } | null;
  failure: string | null;
};

describe("campaign imports", () => {
  const pool = createPgPool(TEST_DB_URL);
  const db = createDrizzleDb(pool);
  const storage = new InMemoryStorage();
  let session: ReturnType<typeof buildTestApp>;

  /** What the worker does: every recorded event to each of its durable handlers. */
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

  /** Announces, sends in parts and completes a file; answers the checked import. */
  async function upload(actor: TestActor, campaignId: string, file: Buffer, mimeType: string, contentType = "locations") {
    const created = await session.injectAs(actor, {
      method: "POST",
      url: importsUrl(campaignId),
      payload: { contentType, fileName: mimeType === "application/zip" ? "export.zip" : "orte.json", mimeType, sizeBytes: file.length },
    });

    expect(created.statusCode).toBe(201);
    const { id, partSizeBytes } = created.json<ImportAnswer>();

    for (let part = 0; part * partSizeBytes < file.length; part += 1) {
      const sent = await session.injectAs(actor, {
        method: "PUT",
        url: `${importsUrl(campaignId)}/${id}/parts/${part + 1}`,
        headers: { "content-type": "application/octet-stream" },
        payload: file.subarray(part * partSizeBytes, (part + 1) * partSizeBytes),
      });

      expect(sent.statusCode).toBe(200);
    }

    const completed = await session.injectAs(actor, { method: "POST", url: `${importsUrl(campaignId)}/${id}/complete` });

    expect(completed.statusCode).toBe(202);
    await runDurableHandlers();
    return getImport(actor, campaignId, id);
  }

  async function getImport(actor: TestActor, campaignId: string, id: string): Promise<ImportAnswer> {
    const response = await session.injectAs(actor, { method: "GET", url: `${importsUrl(campaignId)}/${id}` });

    expect(response.statusCode).toBe(200);
    return response.json<ImportAnswer>();
  }

  async function confirm(actor: TestActor, campaignId: string, id: string, options: { strategy: string; actions?: Record<string, string> }) {
    const response = await session.injectAs(actor, {
      method: "POST",
      url: `${importsUrl(campaignId)}/${id}/confirm`,
      payload: { strategy: options.strategy, actions: options.actions ?? {} },
    });

    expect(response.statusCode).toBe(202);
    await runDurableHandlers();
    return getImport(actor, campaignId, id);
  }

  const template = (records: Record<string, unknown>[]) =>
    Buffer.from(JSON.stringify({ format: "questaria.campaign-export", formatVersion: 1, files: { locations: records } }));

  /** A hand-written file: a tower with a cellar (listed first), the harbour again and a planet. */
  const handWritten = () =>
    template([
      { id: "2", parentId: "1", asset: { title: "Cellar" }, locationType: "ROOM", connections: [
        { key: "to-harbour", targetId: "99", kind: "ROAD", travelMinutes: 10, travelMode: null, danger: null, bidirectional: true, note: null },
      ] },
      { id: "1", asset: { title: "Old tower", summary: "Crumbling", status: "ACTIVE" }, tags: ["Ruin", "Night"], locationType: "BUILDING" },
      { id: "3", asset: { title: "harbour" }, locationType: "CITY" },
      { id: "4", asset: { title: "Mars" }, locationType: "PLANET" },
    ]);

  async function exportZip(): Promise<Buffer> {
    const response = await session.injectAs(GM, {
      method: "POST",
      url: `/api/v1/campaigns/${ID.campaign}/exports`,
      payload: { includeMedia: true },
    });

    expect(response.statusCode).toBe(202);
    await runDurableHandlers();
    const [row] = await db.select().from(campaignExports).where(eq(campaignExports.id, response.json<{ id: string }>().id));

    expect(row).toMatchObject({ status: "READY" });
    const key = row?.storageKey ?? "";
    const chunks: Buffer[] = [];

    for await (const chunk of await storage.getStream(key)) chunks.push(chunk as Buffer);
    return Buffer.concat(chunks);
  }

  beforeAll(async () => {
    session = buildTestApp({ publicPorts: { storagePort: storage } });
    await session.app.ready();
  });

  beforeEach(async () => {
    storage.clear();
    await seedFullCampaign(db);
    // The seeded campaign's document, so an export with media finds its file.
    await storage.put({
      key: `media/${ID.campaign}/${ID.media}.pdf`,
      stream: Readable.from([Buffer.from("%PDF")]),
      contentType: "application/pdf",
      contentLength: 4,
    });
  });

  afterAll(async () => {
    await session.app.close();
    await pool.end();
  });

  it("checks a hand-written file: new entries, duplicates by name, missing references, refused values", async () => {
    const checked = await upload(EDITOR, ID.campaign, handWritten(), "application/json");

    expect(checked.status).toBe("CHECKED");
    const byName = new Map(checked.preview?.entries.map((entry) => [entry.name, entry]));

    expect(byName.get("Old tower")).toMatchObject({ status: "NEW", match: null, issues: [], invalid: false });
    expect(byName.get("Cellar")).toMatchObject({
      status: "NEW",
      issues: [{ path: "connections.0.targetId", code: "REFERENCE_MISSING" }],
      invalid: false,
    });
    expect(byName.get("harbour")).toMatchObject({ status: "DUPLICATE", match: { assetId: ID.locationAsset, by: "NAME" } });
    expect(byName.get("Mars")).toMatchObject({ invalid: true, issues: [{ path: "type", code: "INVALID" }] });
  });

  it("writes the chosen entries: the cellar inside the new tower, tags by name, origins noted, duplicates skipped", async () => {
    const checked = await upload(GM, ID.campaign, handWritten(), "application/json");
    const done = await confirm(GM, ID.campaign, checked.id, { strategy: "SKIP" });

    expect(done.status).toBe("DONE");
    const outcomes = Object.fromEntries(done.result?.entries.map((entry) => [entry.name, entry.outcome]) ?? []);

    expect(outcomes).toEqual({ Cellar: "CREATED", "Old tower": "CREATED", harbour: "SKIPPED", Mars: "SKIPPED" });

    const tower = done.result?.entries.find((entry) => entry.name === "Old tower");
    const cellar = done.result?.entries.find((entry) => entry.name === "Cellar");
    const [towerRow] = await db.select().from(locations).where(eq(locations.assetId, tower?.assetId ?? ""));
    const [cellarRow] = await db.select().from(locations).where(eq(locations.assetId, cellar?.assetId ?? ""));

    expect(cellarRow?.parentId).toBe(towerRow?.id);
    expect(cellarRow?.connections).toEqual([]);
    const [towerAsset] = await db.select().from(assets).where(eq(assets.id, tower?.assetId ?? ""));

    expect(towerAsset).toMatchObject({ title: "Old tower", summary: "Crumbling", status: "ACTIVE" });
    const tagNames = await db
      .select({ name: tags.name })
      .from(assetTags)
      .innerJoin(tags, eq(tags.id, assetTags.tagId))
      .where(eq(assetTags.assetId, tower?.assetId ?? ""));

    expect(tagNames.map((tag) => tag.name).sort()).toEqual(["Night", "Ruin"]);
    expect(await db.select().from(assetOrigins).where(eq(assetOrigins.campaignId, ID.campaign))).toHaveLength(2);
    // The file is gone once written.
    expect(await storage.exists(`imports/${ID.campaign}/${checked.id}.json`)).toBe(false);
  });

  it("finds translated texts and the content they mention again under the new places", async () => {
    const text = (id: string) => `Ask at @[Old tower](location:${id}).`;
    const checked = await upload(
      GM,
      ID.campaign,
      template([
        {
          assetId: "e7000000-0000-4000-8000-000000000001",
          id: "2",
          asset: {
            title: "Keller",
            language: "de",
            translations: { en: { title: "Cellar", summary: null, texts: { "connections/targetId:1/note": "Only at night", "connections/targetId:99/note": "Gone", description: text("e7000000-0000-4000-8000-000000000002") } } },
          },
          locationType: "ROOM",
          description: "Dunkel.",
          connections: [{ key: "up", targetId: "1", kind: "PATH", travelMinutes: null, travelMode: null, danger: null, bidirectional: true, note: "Nur nachts" }],
        },
        { assetId: "e7000000-0000-4000-8000-000000000002", id: "1", asset: { title: "Old tower" }, locationType: "BUILDING" },
      ]),
      "application/json",
    );
    const done = await confirm(GM, ID.campaign, checked.id, { strategy: "SKIP" });
    const idOf = (name: string) => done.result?.entries.find((entry) => entry.name === name)?.assetId ?? "";
    const [tower] = await db.select().from(locations).where(eq(locations.assetId, idOf("Old tower")));
    const [translation] = await db.select().from(assetTranslations).where(eq(assetTranslations.assetId, idOf("Keller")));

    expect(translation?.texts).toEqual({
      [`connections/targetId:${tower?.id}/note`]: "Only at night",
      description: text(idOf("Old tower")),
    });
  });

  it("overwrites a duplicate when chosen for that entry", async () => {
    const checked = await upload(GM, ID.campaign, handWritten(), "application/json");
    const harbour = checked.preview?.entries.find((entry) => entry.name === "harbour");
    const done = await confirm(GM, ID.campaign, checked.id, { strategy: "SKIP", actions: { [harbour?.key ?? ""]: "OVERWRITE" } });

    expect(done.result?.entries.find((entry) => entry.name === "harbour")?.outcome).toBe("UPDATED");
    const [row] = await db.select().from(locations).where(eq(locations.assetId, ID.locationAsset));
    const [asset] = await db.select().from(assets).where(eq(assets.id, ID.locationAsset));

    expect(row?.locationType).toBe("CITY");
    expect(asset?.title).toBe("harbour");
  });

  it("brings places of an export into another campaign with their pictures, and finds them again by origin", async () => {
    await db.insert(mediaFiles).values({
      id: PICTURE.media,
      campaignId: ID.campaign,
      scope: "CAMPAIGN",
      storageKey: `media/${ID.campaign}/${PICTURE.media}.png`,
      originalName: "harbour.png",
      mimeType: "image/png",
      sizeBytes: PIXEL_PNG.length,
      sha256: "0".repeat(64),
      uploadedBy: ID.gm,
      status: "READY",
    });
    await storage.put({
      key: `media/${ID.campaign}/${PICTURE.media}.png`,
      stream: Readable.from([PIXEL_PNG]),
      contentType: "image/png",
      contentLength: PIXEL_PNG.length,
    });
    await db.insert(assetMedia).values({
      id: PICTURE.assignment,
      campaignId: ID.campaign,
      assetId: ID.locationAsset,
      mediaId: PICTURE.media,
      role: "COVER",
      altText: "The harbour at dawn",
      visibility: "WITH_ASSET",
      isPrimary: true,
    });
    const zip = await exportZip();

    const checked = await upload(FOREIGN_GM, ID.foreignCampaign, zip, "application/zip");
    const harbour = checked.preview?.entries.find((entry) => entry.name === "Harbour");

    expect(harbour).toMatchObject({ status: "NEW", mediaFiles: 1 });
    // The ambience it names is no place: it stays behind.
    expect(harbour?.issues).toContainEqual({ path: "ambienceAssetIds.0", code: "REFERENCE_MISSING" });

    const done = await confirm(FOREIGN_GM, ID.foreignCampaign, checked.id, { strategy: "SKIP" });
    const created = done.result?.entries.find((entry) => entry.name === "Harbour");

    expect(created?.outcome).toBe("CREATED");
    expect(done.result?.mediaFiles).toBe(1);
    const pictures = await db
      .select({ role: assetMedia.role, altText: assetMedia.altText, campaignId: mediaFiles.campaignId })
      .from(assetMedia)
      .innerJoin(mediaFiles, eq(mediaFiles.id, assetMedia.mediaId))
      .where(and(eq(assetMedia.assetId, created?.assetId ?? ""), isNull(assetMedia.deletedAt)));

    expect(pictures).toEqual([{ role: "COVER", altText: "The harbour at dawn", campaignId: ID.foreignCampaign }]);

    // The same file again: now a duplicate by origin, also after the content was renamed.
    await db.update(assets).set({ title: "Old harbour" }).where(eq(assets.id, created?.assetId ?? ""));
    const again = await upload(FOREIGN_GM, ID.foreignCampaign, zip, "application/zip");

    expect(again.preview?.entries.find((entry) => entry.name === "Harbour")).toMatchObject({
      status: "DUPLICATE",
      match: { assetId: created?.assetId, by: "ORIGIN" },
    });
  });

  it("refuses players, a second import under way, and files that aren't ours", async () => {
    const forPlayer = await session.injectAs(PLAYER, { method: "GET", url: importsUrl(ID.campaign) });

    expect(forPlayer.statusCode).toBe(404);
    const broken = await upload(GM, ID.campaign, Buffer.from("{ nothing"), "application/json");

    expect(broken).toMatchObject({ status: "FAILED", failure: "format" });
    const first = await session.injectAs(GM, {
      method: "POST",
      url: importsUrl(ID.campaign),
      payload: { contentType: "locations", fileName: "a.json", mimeType: "application/json", sizeBytes: 10 },
    });
    const second = await session.injectAs(GM, {
      method: "POST",
      url: importsUrl(ID.campaign),
      payload: { contentType: "locations", fileName: "b.json", mimeType: "application/json", sizeBytes: 10 },
    });

    expect(first.statusCode).toBe(201);
    expect(second.statusCode).toBe(409);
    expect(second.json()).toMatchObject({ error: { details: { reason: "importRunning" } } });

    const removed = await session.injectAs(GM, { method: "DELETE", url: `${importsUrl(ID.campaign)}/${first.json<{ id: string }>().id}` });

    expect(removed.statusCode).toBe(204);
    const unknownKind = await session.injectAs(GM, {
      method: "POST",
      url: importsUrl(ID.campaign),
      payload: { contentType: "letters", fileName: "a.json", mimeType: "application/json", sizeBytes: 10 },
    });

    expect(unknownKind.statusCode).toBe(400);
  });

  it("takes ids an AI made up in the shape of a uuid as hand-written ids", async () => {
    const tower = "11111111-1111-1111-1111-111111111111";
    const checked = await upload(
      GM,
      ID.campaign,
      template([
        { id: "00000000-0000-0000-0000-000000000002", parentId: tower, asset: { title: "Made-up cellar" }, locationType: "ROOM" },
        { id: tower, asset: { title: "Made-up tower" }, locationType: "BUILDING" },
      ]),
      "application/json",
    );

    expect(checked.status).toBe("CHECKED");
    expect(checked.preview?.entries.map((entry) => entry.key)).not.toContain(tower);
    const listed = await session.injectAs(GM, { method: "GET", url: importsUrl(ID.campaign) });

    expect(listed.statusCode).toBe(200);
    const done = await confirm(GM, ID.campaign, checked.id, { strategy: "SKIP" });
    const byName = new Map(done.result?.entries.map((entry) => [entry.name, entry.assetId]));
    const [cellar] = await db.select().from(locations).where(eq(locations.assetId, byName.get("Made-up cellar") ?? ""));
    const [towerRow] = await db.select().from(locations).where(eq(locations.assetId, byName.get("Made-up tower") ?? ""));

    expect(cellar?.parentId).toBe(towerRow?.id);
  });

  it("refuses a file with more data than one import may read, before parsing it", async () => {
    const many = Buffer.from(
      JSON.stringify({ format: "questaria.campaign-export", formatVersion: 1, files: { locations: [], filler: Array.from({ length: 250_001 }, () => ({})) } }),
    );
    const refused = await upload(GM, ID.campaign, many, "application/json");

    expect(refused).toMatchObject({ status: "FAILED", failure: "tooLarge" });
  });

  /** Confirms a checked import without letting the worker write it yet. */
  async function confirmOnly(campaignId: string, id: string): Promise<void> {
    const confirmed = await session.injectAs(GM, { method: "POST", url: `${importsUrl(campaignId)}/${id}/confirm`, payload: { strategy: "SKIP", actions: {} } });

    expect(confirmed.statusCode).toBe(202);
  }

  /** A worker began writing, created the tower without its tags and died: its job comes again. */
  async function cutOffAfterTower(checked: ImportAnswer, runs: number): Promise<{ assetId: string; id: string }> {
    const created = await session.injectAs(GM, {
      method: "POST",
      url: `/api/v1/campaigns/${ID.campaign}/locations`,
      payload: { name: "Old tower", type: "BUILDING" },
    });

    expect(created.statusCode).toBe(201);
    const tower = created.json<{ id: string; assetId: string }>();
    const key = checked.preview?.entries.find((entry) => entry.name === "Old tower")?.key as string;

    await db.insert(assetOrigins).values({ assetId: tower.assetId, campaignId: ID.campaign, originAssetId: key });
    await db.insert(campaignImportJournal).values({
      importId: checked.id,
      kind: "ENTRY",
      file: "locations",
      key,
      assetId: tower.assetId,
      targetId: tower.id,
      result: { key, name: "Old tower", outcome: "CREATED", assetId: tower.assetId, error: null, issues: [] },
      complete: false,
    });
    await db
      .update(campaignImports)
      .set({ writeStartedAt: new Date(Date.now() - 60 * 60 * 1000), writeRuns: runs, heartbeatAt: new Date(Date.now() - 60 * 60 * 1000) })
      .where(eq(campaignImports.id, checked.id));
    return tower;
  }

  it("goes on with a write cut off by a dying worker from its journal, finishing the entry it began instead of writing it twice", async () => {
    const checked = await upload(GM, ID.campaign, handWritten(), "application/json");

    await confirmOnly(ID.campaign, checked.id);
    const tower = await cutOffAfterTower(checked, 1);

    await runDurableHandlers();
    const done = await getImport(GM, ID.campaign, checked.id);

    expect(done.status).toBe("DONE");
    expect(Object.fromEntries(done.result?.entries.map((entry) => [entry.name, entry.outcome]) ?? [])).toEqual({
      Cellar: "CREATED",
      "Old tower": "CREATED",
      harbour: "SKIPPED",
      Mars: "SKIPPED",
    });
    expect(await db.select().from(assets).where(and(eq(assets.title, "Old tower"), isNull(assets.deletedAt)))).toHaveLength(1);
    const cellar = done.result?.entries.find((entry) => entry.name === "Cellar");
    const [cellarRow] = await db.select().from(locations).where(eq(locations.assetId, cellar?.assetId ?? ""));

    expect(cellarRow?.parentId).toBe(tower.id);
    const tagNames = await db
      .select({ name: tags.name })
      .from(assetTags)
      .innerJoin(tags, eq(tags.id, assetTags.tagId))
      .where(eq(assetTags.assetId, tower.assetId));

    expect(tagNames.map((tag) => tag.name).sort()).toEqual(["Night", "Ruin"]);
    expect(await db.select().from(campaignImportJournal).where(eq(campaignImportJournal.importId, checked.id))).not.toHaveLength(0);
  });

  it("pauses a write cut off more often than it starts again by itself, and goes on when the person asks", async () => {
    const checked = await upload(GM, ID.campaign, handWritten(), "application/json");

    await confirmOnly(ID.campaign, checked.id);
    await cutOffAfterTower(checked, 3);
    await runDurableHandlers();

    expect(await getImport(GM, ID.campaign, checked.id)).toMatchObject({ status: "PAUSED", failure: null });
    expect(await db.select().from(assets).where(and(eq(assets.title, "Cellar"), isNull(assets.deletedAt)))).toEqual([]);
    const refused = await session.injectAs(GM, { method: "POST", url: `${importsUrl(ID.campaign)}/${checked.id}/confirm`, payload: { strategy: "SKIP", actions: {} } });

    expect(refused.statusCode).toBe(409);
    const resumed = await session.injectAs(GM, { method: "POST", url: `${importsUrl(ID.campaign)}/${checked.id}/resume` });

    expect(resumed.statusCode).toBe(202);
    expect(resumed.json<ImportAnswer>().status).toBe("APPLYING");
    await runDurableHandlers();

    expect(await getImport(GM, ID.campaign, checked.id)).toMatchObject({ status: "DONE" });
    expect(await db.select().from(assets).where(and(eq(assets.title, "Old tower"), isNull(assets.deletedAt)))).toHaveLength(1);
    expect(await db.select().from(assets).where(and(eq(assets.title, "Cellar"), isNull(assets.deletedAt)))).toHaveLength(1);
    const again = await session.injectAs(GM, { method: "POST", url: `${importsUrl(ID.campaign)}/${checked.id}/resume` });

    expect(again.statusCode).toBe(409);
    expect(again.json()).toMatchObject({ error: { details: { reason: "importNotPaused" } } });
  });

  it("starts a write again whose worker went silent and whose job is gone, and pauses it once it was cut off too often", async () => {
    const watch = appContainerOf(session.app).schedules.list().find((task) => task.name === "import-export.imports.watch");
    const checked = await upload(GM, ID.campaign, handWritten(), "application/json");

    await confirmOnly(ID.campaign, checked.id);
    await db.delete(eventOutbox);
    await cutOffAfterTower(checked, 1);
    await watch?.run(new Date());

    expect(await db.select({ name: eventOutbox.name }).from(eventOutbox)).toEqual([{ name: "import-export.import.resumed" }]);
    await db.delete(eventOutbox);
    await db.update(campaignImports).set({ writeRuns: 3, heartbeatAt: new Date(Date.now() - 60 * 60 * 1000) }).where(eq(campaignImports.id, checked.id));
    await watch?.run(new Date());

    expect(await getImport(GM, ID.campaign, checked.id)).toMatchObject({ status: "PAUSED" });
    const dropped = await session.injectAs(GM, { method: "DELETE", url: `${importsUrl(ID.campaign)}/${checked.id}` });

    expect(dropped.statusCode).toBe(204);
  });

  it("empties a feat's link to content the other campaign lacks instead of refusing the feat", async () => {
    await db
      .update(feats)
      .set({
        choices: [
          {
            key: "pick",
            label: "Pick",
            choiceType: "FEATURE_OPTION",
            minimumSelections: 1,
            maximumSelections: 1,
            dependsOnChoiceKey: null,
            optionFilter: null,
            displayOrder: 0,
            options: [
              { code: "linked", label: "Linked", linkedAssetId: ID.featureAsset },
              { code: "plain", label: "Plain", linkedAssetId: null },
            ],
          },
        ],
      })
      .where(eq(feats.id, ID.feat));
    const zip = await exportZip();
    const checked = await upload(FOREIGN_GM, ID.foreignCampaign, zip, "application/zip", "feats");
    const done = await confirm(FOREIGN_GM, ID.foreignCampaign, checked.id, { strategy: "SKIP" });
    const entry = done.result?.entries.find((candidate) => candidate.name === "Alert");

    expect(entry).toMatchObject({ outcome: "CREATED", issues: [expect.objectContaining({ code: "REFERENCE_MISSING" })] });
    const [copy] = await db.select().from(feats).where(eq(feats.assetId, entry?.assetId ?? ""));

    expect((copy?.choices as { options: { code: string }[] }[])[0]?.options.map((option) => option.code)).toEqual(["plain"]);
  });

  it("hands out a template per kind", async () => {
    const types = await session.injectAs(GM, { method: "GET", url: `${importsUrl(ID.campaign)}/types` });

    expect(types.json<{ data: { contentType: string }[] }>().data.map((type) => type.contentType)).toContain("locations");
    const response = await session.injectAs(GM, { method: "GET", url: `${importsUrl(ID.campaign)}/templates/locations` });

    expect(response.statusCode).toBe(200);
    const template = response.json<{ format: string; formatVersion: number; files: { locations: unknown[] } }>();

    expect(template).toMatchObject({ format: "questaria.campaign-export", formatVersion: 1 });
    expect(template.files.locations[0]).toMatchObject({ id: "ort-nebelkueste", type: "REGION" });
  });

  it("has templates whose example entries every kind accepts", async () => {
    const { imports } = appContainerOf(session.app).dependencies.require<ImportExportModuleDependencies>(IMPORT_EXPORT_MODULE_DEPENDENCIES);
    const refs = {
      asset: (_path: string, id: unknown) => (typeof id === "string" ? id : null),
      assets: (_path: string, ids: unknown) => (Array.isArray(ids) ? (ids as string[]) : []),
      row: (_path: string, id: unknown) => (typeof id === "string" ? id : null),
      rowIn: (_file: string, _path: string, id: unknown) => (typeof id === "string" ? id : null),
      names: isExportId,
      misfit: () => {},
      related: () => undefined,
    };

    expect(imports.ownTypes().map((type) => type.file).sort()).toEqual([
      "backgrounds",
      "encounters",
      "factions",
      "feats",
      "items",
      "locations",
      "monsters",
      "npcs",
      "quests",
      "spell-lists",
      "spells",
    ]);
    for (const type of imports.types()) {
      const parsed = type.schema.safeParse(type.toCommand(structuredClone(type.example), refs));

      expect({ file: type.file, issues: parsed.success ? [] : parsed.error.issues }).toEqual({ file: type.file, issues: [] });
    }
  });

  it("brings every story kind of an export into another campaign, the later ones naming the earlier", async () => {
    const zip = await exportZip();
    const created = new Map<string, string>();

    for (const contentType of ["locations", "npcs", "factions", "monsters", "quests", "encounters"]) {
      const checked = await upload(FOREIGN_GM, ID.foreignCampaign, zip, "application/zip", contentType);

      expect({ contentType, status: checked.status }).toEqual({ contentType, status: "CHECKED" });
      const done = await confirm(FOREIGN_GM, ID.foreignCampaign, checked.id, { strategy: "SKIP" });

      for (const entry of done.result?.entries ?? []) {
        expect({ contentType, name: entry.name, outcome: entry.outcome }).toEqual({ contentType, name: entry.name, outcome: "CREATED" });
        created.set(entry.name, entry.assetId ?? "");
      }
    }

    // The encounter names the monster and the person that came in before it.
    const [encounter] = await db.select().from(encounters).where(eq(encounters.assetId, created.get("Ambush") ?? ""));

    expect((encounter?.monsters as { monsterAssetId: string }[]).map((monster) => monster.monsterAssetId)).toEqual([created.get("Goblin")]);
    expect(encounter?.state).toBe("PLANNED");
    const [monster] = await db.select().from(monsters).where(eq(monsters.assetId, created.get("Goblin") ?? ""));
    const [statBlock] = await db.select().from(actors).where(eq(actors.id, monster?.actorId ?? ""));

    expect(statBlock?.campaignId).toBe(ID.foreignCampaign);
  }, SEVERAL_IMPORTS_MS);

  it("brings every rule kind of an export into another campaign, never released, copies with a free code", async () => {
    const zip = await exportZip();
    const created = new Map<string, string>();

    for (const contentType of ["spell-lists", "spells", "items", "feats", "backgrounds"]) {
      const checked = await upload(FOREIGN_GM, ID.foreignCampaign, zip, "application/zip", contentType);

      expect({ contentType, status: checked.status }).toEqual({ contentType, status: "CHECKED" });
      const done = await confirm(FOREIGN_GM, ID.foreignCampaign, checked.id, { strategy: "SKIP" });

      for (const entry of done.result?.entries ?? []) {
        expect({ contentType, name: entry.name, outcome: entry.outcome }).toEqual({ contentType, name: entry.name, outcome: "CREATED" });
        created.set(entry.name, entry.assetId ?? "");
      }
    }
    const [rope] = await db.select().from(assets).where(eq(assets.id, created.get("Rope") ?? ""));

    expect(rope).toMatchObject({ campaignId: ID.foreignCampaign, releasedToPlayers: false, assetType: "ITEM" });

    // Again, as a copy: the code it had is taken now.
    const again = await upload(FOREIGN_GM, ID.foreignCampaign, zip, "application/zip", "items");

    expect(again.preview?.entries).toEqual([expect.objectContaining({ name: "Rope", status: "DUPLICATE", match: expect.objectContaining({ by: "ORIGIN" }) })]);
    const copied = await confirm(FOREIGN_GM, ID.foreignCampaign, again.id, { strategy: "COPY" });
    const copy = copied.result?.entries[0];

    expect(copy?.outcome).toBe("COPIED");
    const [copiedItem] = await db.select().from(items).where(eq(items.assetId, copy?.assetId ?? ""));

    expect(copiedItem?.code).toBe("rope-2");
  }, SEVERAL_IMPORTS_MS);

  it("finds the campaign's copy of global content a file names, in the campaign's edition, and empties what has none", async () => {
    const family = "f3000000-0000-4000-8000-000000000001";
    const lists = {
      old: { asset: "f3000000-0000-4000-8000-000000000002", row: "f3000000-0000-4000-8000-000000000003", ruleset: ID.otherRuleset, code: "wizard-2014" },
      current: { asset: "f3000000-0000-4000-8000-000000000004", row: "f3000000-0000-4000-8000-000000000005", ruleset: ID.ruleset, code: "wizard-2024" },
      uncopied: { asset: "f3000000-0000-4000-8000-000000000006", row: "f3000000-0000-4000-8000-000000000007", ruleset: ID.ruleset, code: "cleric-2024" },
      undescribed: { asset: "f3000000-0000-4000-8000-00000000000a", row: "f3000000-0000-4000-8000-00000000000b", ruleset: ID.ruleset, code: "druid-2024" },
    };
    const copy = { asset: "f3000000-0000-4000-8000-000000000008", row: "f3000000-0000-4000-8000-000000000009" };

    await db.insert(assetFamilies).values({ id: family, assetType: "SPELL_LIST", code: "wizard-list", name: "Wizard" });
    for (const list of Object.values(lists)) {
      await db.insert(assets).values({
        id: list.asset,
        assetType: "SPELL_LIST",
        title: "Global spells",
        slug: list.code,
        scope: "SYSTEM",
        origin: "DEFAULT",
        status: "ACTIVE",
        assetFamilyId: list === lists.old || list === lists.current ? family : null,
        rulesetPolicy: "RESTRICTED",
      });
      await db.insert(assetRulesets).values({ assetId: list.asset, rulesetId: list.ruleset });
      await db.insert(spellLists).values({ id: list.row, assetId: list.asset, code: list.code });
    }
    await db.insert(assets).values({
      id: copy.asset,
      assetType: "SPELL_LIST",
      title: "Wizard spells",
      slug: "wizard",
      scope: "CAMPAIGN",
      origin: "CUSTOM",
      campaignId: ID.foreignCampaign,
      status: "ACTIVE",
    });
    await db.insert(spellLists).values({ id: copy.row, assetId: copy.asset, campaignId: ID.foreignCampaign, code: "wizard" });
    await db.insert(assetOrigins).values({ assetId: copy.asset, campaignId: ID.foreignCampaign, originAssetId: lists.current.asset });
    const missing = "f3000000-0000-4000-8000-0000000000ff";
    const file = Buffer.from(
      JSON.stringify({
        format: "questaria.campaign-export",
        formatVersion: 1,
        systemReferences: [
          { assetId: lists.old.asset, assetType: "SPELL_LIST", slug: lists.old.code, family: "wizard-list", rulesets: [] },
          { assetId: lists.uncopied.asset, assetType: "SPELL_LIST", slug: lists.uncopied.code, family: null, rulesets: [] },
        ],
        files: {
          spells: [
            {
              asset: { title: "Spark", status: "ACTIVE" },
              code: "spark",
              level: 0,
              school: "EVOCATION",
              castingTimeType: "ACTION",
              rangeType: "TOUCH",
              durationType: "INSTANTANEOUS",
              description: "A spark.",
              spellListIds: [lists.old.asset, lists.uncopied.asset, lists.undescribed.asset, missing],
            },
          ],
        },
      }),
    );
    const checked = await upload(FOREIGN_GM, ID.foreignCampaign, file, "application/json", "spells");

    expect(checked.preview?.entries[0]?.issues).toEqual([
      { path: "spellListIds.1", code: "REFERENCE_MISSING" },
      { path: "spellListIds.2", code: "REFERENCE_MISSING" },
      { path: "spellListIds.3", code: "REFERENCE_MISSING" },
    ]);
    const done = await confirm(FOREIGN_GM, ID.foreignCampaign, checked.id, { strategy: "SKIP" });
    const [spark] = await db.select().from(spells).where(eq(spells.assetId, done.result?.entries[0]?.assetId ?? ""));

    expect(spark?.spellListIds).toEqual([copy.asset]);
  });
});
