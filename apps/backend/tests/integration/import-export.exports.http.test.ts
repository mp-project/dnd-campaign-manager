import { Readable } from "node:stream";

import { eq, sql } from "drizzle-orm";
import { strFromU8, unzipSync } from "fflate";

import { createDrizzleDb, createPgPool } from "#core/db/pool";
import {
  assetFamilies,
  assetReferences,
  assetRulesets,
  assets,
  campaignExports,
  eventOutbox,
  notes,
} from "#core/db/schema";
import type { DomainEvent } from "#core/events/DomainEvent";
import { InMemoryStorage } from "#core/storage/inMemoryStorage";
import { appContainerOf } from "#src/app";
import {
  IMPORT_EXPORT_MODULE_DEPENDENCIES,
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

const exportsUrl = `/api/v1/campaigns/${ID.campaign}/exports`;
const MEDIA_KEY = `media/${ID.campaign}/${ID.media}.pdf`;

const PLAYER_NOTE = { asset: "d1000000-0000-4000-8000-000000000001", note: "f1000000-0000-4000-8000-000000000001" };
const GM_PRIVATE_NOTE = { asset: "d1000000-0000-4000-8000-000000000002", note: "f1000000-0000-4000-8000-000000000002" };
const EDITOR_PRIVATE_NOTE = { asset: "d1000000-0000-4000-8000-000000000003", note: "f1000000-0000-4000-8000-000000000003" };
const SELECTED_NOTE = { asset: "d1000000-0000-4000-8000-000000000004", note: "f1000000-0000-4000-8000-000000000004" };

type Records = Record<string, unknown>[];

describe("campaign exports", () => {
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

  async function readZip(key: string): Promise<Record<string, Uint8Array>> {
    const chunks: Buffer[] = [];

    for await (const chunk of await storage.getStream(key)) chunks.push(chunk as Buffer);
    return unzipSync(new Uint8Array(Buffer.concat(chunks)));
  }

  const json = <T>(files: Record<string, Uint8Array>, path: string): T => JSON.parse(strFromU8(files[path]!)) as T;

  async function exportAs(actor: TestActor, includeMedia = true) {
    const response = await session.injectAs(actor, { method: "POST", url: exportsUrl, payload: { includeMedia } });

    expect(response.statusCode).toBe(202);
    await runDurableHandlers();
    return response.json<{ id: string }>().id;
  }

  async function seedNote(
    ids: { asset: string; note: string },
    author: string,
    visibility: "PRIVATE" | "GM_ONLY" | "SELECTED" | "ALL",
  ): Promise<void> {
    await db.insert(assets).values({
      id: ids.asset,
      title: `Note ${ids.asset.slice(-1)}`,
      slug: `note-${ids.asset.slice(-1)}`,
      scope: "CAMPAIGN",
      origin: "CUSTOM",
      campaignId: ID.campaign,
      assetType: "NOTE",
      status: "ACTIVE",
      createdBy: author,
    });
    await db.insert(notes).values({
      id: ids.note,
      campaignId: ID.campaign,
      assetId: ids.asset,
      content: "Text",
      visibility,
      visibleTo: visibility === "SELECTED" ? [ID.player] : [],
      createdBy: author,
    });
  }

  beforeAll(async () => {
    session = buildTestApp({ publicPorts: { storagePort: storage } });
    await session.app.ready();
  });

  beforeEach(async () => {
    storage.clear();
    await seedFullCampaign(db);
    await storage.put({ key: MEDIA_KEY, stream: Readable.from([Buffer.from("%PDF")]), contentType: "application/pdf" });
    await seedNote(PLAYER_NOTE, ID.player, "ALL");
    await seedNote(GM_PRIVATE_NOTE, ID.gm, "PRIVATE");
    await seedNote(EDITOR_PRIVATE_NOTE, ID.editor, "PRIVATE");
    await seedNote(SELECTED_NOTE, ID.gm, "SELECTED");
  });

  afterAll(async () => {
    await session.app.close();
    await pool.end();
  });

  it("names every table with campaign rows exactly once: exported, folded into content or left out", async () => {
    const { exports } = appContainerOf(session.app).dependencies.require<ImportExportModuleDependencies>(
      IMPORT_EXPORT_MODULE_DEPENDENCIES,
    );
    const tables = await db.execute<{ table_name: string }>(sql`
      select distinct table_name from information_schema.columns
      where table_schema = 'public' and column_name = 'campaign_id'
      order by table_name
    `);
    const covered = exports.coveredTables();

    expect(tables.rows.map((row) => row.table_name).filter((table) => !covered.has(table))).toEqual([]);
    expect([...covered].filter(([, by]) => by.length > 1)).toEqual([]);
  });

  it("builds the whole campaign into a ZIP file the game master downloads", async () => {
    const id = await exportAs(GM);
    const read = await session.injectAs(GM, { method: "GET", url: `${exportsUrl}/${id}` });

    expect(read.statusCode).toBe(200);
    const row = read.json<{ status: string; counts: Record<string, number>; progress: { done: number; total: number } }>();

    expect(row.status).toBe("READY");
    expect(row.progress.done).toBe(row.progress.total);
    expect(row.counts.media).toBe(1);

    const files = await readZip(`exports/${ID.campaign}/${id}.zip`);
    const manifest = json<{
      format: string;
      formatVersion: number;
      campaign: { ruleset: { code: string; editionYear: number } };
      files: { name: string; records: number }[];
    }>(files, "manifest.json");

    expect(manifest).toMatchObject({ format: "questaria.campaign-export", formatVersion: 1 });
    expect(manifest.campaign.ruleset.editionYear).toEqual(expect.any(Number));
    for (const file of manifest.files) expect(json<Records>(files, `data/${file.name}.json`)).toHaveLength(file.records);

    // Nothing names the people of this campaign.
    const everything = Object.entries(files)
      .filter(([path]) => path.endsWith(".json"))
      .map(([, bytes]) => strFromU8(bytes))
      .join("\n");

    expect(everything).not.toMatch(/"(createdBy|updatedBy|uploadedBy|requestedBy|campaignId)"/);
    expect(everything).not.toContain(ID.player);
    expect(Object.keys(files).some((path) => /invitation|membership|share|notification|history/.test(path))).toBe(false);

    const characters = json<Records>(files, "data/characters.json");

    expect(characters).toEqual([expect.objectContaining({ id: ID.character, playerId: null })]);
    expect(characters[0]?.asset).toMatchObject({ type: "PLAYER_CHARACTER", title: "Mira" });
    expect(json<Records>(files, "data/sessions.json").every((session) => (session.participantIds as unknown[]).length === 0)).toBe(true);

    const noteIds = json<Records>(files, "data/notes.json").map((note) => note.id);

    expect(noteIds).toEqual(expect.arrayContaining([ID.note, SELECTED_NOTE.note]));
    expect(noteIds).not.toContain(PLAYER_NOTE.note);
    // Private notes never come along, the exporting game master's own included: every game master and editor can download it.
    expect(noteIds).not.toContain(GM_PRIVATE_NOTE.note);
    expect(noteIds).not.toContain(EDITOR_PRIVATE_NOTE.note);
    expect(json<Records>(files, "data/notes.json").find((note) => note.id === SELECTED_NOTE.note)).toMatchObject({
      visibility: "GM_ONLY",
      visibleTo: [],
    });

    const [mediaFile] = json<Records>(files, "data/media-files.json");

    expect(mediaFile).toMatchObject({ id: ID.media, file: `media/${ID.media}/map.pdf` });
    expect(strFromU8(files[`media/${ID.media}/map.pdf`]!)).toBe("%PDF");

    const link = await session.injectAs(GM, { method: "GET", url: `${exportsUrl}/${id}/link` });

    expect(link.json()).toEqual({ url: null, expiresInSeconds: null });

    const file = await session.injectAs(EDITOR, { method: "GET", url: `${exportsUrl}/${id}/file` });

    expect(file.statusCode).toBe(200);
    expect(file.headers["content-type"]).toBe("application/zip");
    expect(file.headers["content-disposition"]).toMatch(/^attachment; filename=".+\.zip"$/);
    expect(file.rawPayload.length).toBeGreaterThan(0);
  });

  it("leaves the files out unless asked and keeps every private note out", async () => {
    const id = await exportAs(EDITOR, false);
    const files = await readZip(`exports/${ID.campaign}/${id}.zip`);
    const noteIds = json<Records>(files, "data/notes.json").map((note) => note.id);

    expect(Object.keys(files).some((path) => path.startsWith("media/"))).toBe(false);
    expect(json<Records>(files, "data/media-files.json")[0]).toMatchObject({ file: null });
    expect(noteIds).toContain(ID.note);
    expect(noteIds).not.toContain(EDITOR_PRIVATE_NOTE.note);
    expect(noteIds).not.toContain(GM_PRIVATE_NOTE.note);
  });

  it("names global content the campaign refers to by type, slug, family and ruleset instead of by id", async () => {
    const family = "f2000000-0000-4000-8000-000000000001";
    const fireball = "d2000000-0000-4000-8000-000000000001";

    await db.insert(assetFamilies).values({ id: family, assetType: "SPELL", code: "fireball", name: "Fireball" });
    await db.insert(assets).values({
      id: fireball,
      assetType: "SPELL",
      title: "Fireball",
      slug: "fireball",
      scope: "SYSTEM",
      origin: "DEFAULT",
      status: "ACTIVE",
      assetFamilyId: family,
      rulesetPolicy: "RESTRICTED",
    });
    await db.insert(assetRulesets).values({ assetId: fireball, rulesetId: ID.ruleset });
    await db
      .insert(assetReferences)
      .values({ sourceAssetId: ID.spellAsset, targetAssetId: fireball, path: "spells.0", kind: "SPELL", position: 0 });

    const id = await exportAs(GM, false);
    const manifest = json<{ systemReferences: unknown[] }>(await readZip(`exports/${ID.campaign}/${id}.zip`), "manifest.json");

    expect(manifest.systemReferences).toEqual([
      {
        assetId: fireball,
        assetType: "SPELL",
        slug: "fireball",
        title: "Fireball",
        family: "fireball",
        rulesets: [{ code: expect.any(String), editionYear: expect.any(Number) }],
      },
    ]);
  });

  it("previews what an export would hold, without private notes, and the files' size", async () => {
    const preview = await session.injectAs(GM, { method: "GET", url: `${exportsUrl}/preview` });

    expect(preview.statusCode).toBe(200);
    expect(preview.json()).toMatchObject({ mediaFiles: 1, mediaBytes: 4 });
    // The seeded note and the one shared with chosen players.
    expect(preview.json().counts).toMatchObject({ notes: 2, characters: 1 });

    const byEditor = await session.injectAs(EDITOR, { method: "GET", url: `${exportsUrl}/preview` });

    expect(byEditor.json().counts.notes).toBe(2);
    expect((await session.injectAs(PLAYER, { method: "GET", url: `${exportsUrl}/preview` })).statusCode).toBe(404);
    expect(await db.select().from(campaignExports)).toEqual([]);
  });

  it("deletes a finished export with its file, but not one under way", async () => {
    const id = await exportAs(GM, false);
    const key = `exports/${ID.campaign}/${id}.zip`;

    expect(await storage.exists(key)).toBe(true);
    expect((await session.injectAs(PLAYER, { method: "DELETE", url: `${exportsUrl}/${id}` })).statusCode).toBe(404);
    expect((await session.injectAs(EDITOR, { method: "DELETE", url: `${exportsUrl}/${id}` })).statusCode).toBe(204);
    expect(await storage.exists(key)).toBe(false);
    expect((await session.injectAs(GM, { method: "GET", url: `${exportsUrl}/${id}` })).statusCode).toBe(404);

    const running = await session.injectAs(GM, { method: "POST", url: exportsUrl, payload: { includeMedia: false } });
    const refused = await session.injectAs(GM, { method: "DELETE", url: `${exportsUrl}/${running.json().id}` });

    expect(refused.statusCode).toBe(409);
    expect(refused.json().error.details).toMatchObject({ reason: "exportRunning" });
  });

  it("runs one export of a campaign at a time and hides exports from players", async () => {
    const first = await session.injectAs(GM, { method: "POST", url: exportsUrl, payload: { includeMedia: false } });

    expect(first.statusCode).toBe(202);
    expect(first.json()).toMatchObject({ status: "PENDING" });

    const second = await session.injectAs(EDITOR, { method: "POST", url: exportsUrl, payload: { includeMedia: false } });

    expect(second.statusCode).toBe(409);
    expect(second.json().error.details).toMatchObject({ reason: "exportRunning" });

    const notReady = await session.injectAs(GM, { method: "GET", url: `${exportsUrl}/${first.json().id}/link` });

    expect(notReady.statusCode).toBe(409);
    expect(notReady.json().error.details).toMatchObject({ reason: "exportNotReady" });

    for (const request of [
      { method: "GET" as const, url: exportsUrl },
      { method: "POST" as const, url: exportsUrl, payload: { includeMedia: false } },
    ]) {
      expect((await session.injectAs(PLAYER, request)).statusCode).toBe(404);
    }
  });

  it("deletes files past their week and fails exports the worker never finished", async () => {
    const id = await exportAs(GM, false);
    const stale = await session.injectAs(GM, { method: "POST", url: exportsUrl, payload: { includeMedia: false } });
    const now = new Date();

    await db
      .update(campaignExports)
      .set({ expiresAt: new Date(now.getTime() - 1000) })
      .where(eq(campaignExports.id, id));
    await db
      .update(campaignExports)
      .set({ createdAt: new Date(now.getTime() - 2 * 86_400_000) })
      .where(eq(campaignExports.id, stale.json().id));

    const cleanup = appContainerOf(session.app)
      .schedules.list()
      .find((task) => task.name === "import-export.exports.cleanup");

    await cleanup!.run(now);

    expect(await storage.exists(`exports/${ID.campaign}/${id}.zip`)).toBe(false);
    expect((await session.injectAs(GM, { method: "GET", url: `${exportsUrl}/${id}` })).statusCode).toBe(404);
    expect((await session.injectAs(GM, { method: "GET", url: `${exportsUrl}/${stale.json().id}` })).json()).toMatchObject({
      status: "FAILED",
      failure: "stale",
    });
  });
});
