import { Readable } from "node:stream";

import { and, eq, isNull } from "drizzle-orm";
import { strToU8, zipSync } from "fflate";

import { createDrizzleDb, createPgPool } from "#core/db/pool";
import { assets, campaignExports, features, campaignFlags, campaignImports, campaigns, eventOutbox, storylines, storylineSections } from "#core/db/schema";
import type { DomainEvent } from "#core/events/DomainEvent";
import { InMemoryStorage } from "#core/storage/inMemoryStorage";
import { appContainerOf } from "#src/app";
import { IMPORT_EXPORT_MODULE_DEPENDENCIES, type ImportExportModuleDependencies } from "#src/modules/import-export/index";
import { buildTestApp, type TestActor } from "#test/helpers/buildTestApp";
import { FULL_CAMPAIGN_IDS as ID, seedFullCampaign } from "#test/helpers/fullCampaign";

const TEST_DB_URL =
  process.env.TEST_DATABASE_URL ??
  "postgres://postgres:postgres@127.0.0.1:5321/dnd_campaign_manager_test";

const GM: TestActor = { actorId: ID.gm, systemRole: "USER" };
/** Owns no campaign, so the plan has a place for the new one. */
const EDITOR: TestActor = { actorId: ID.editor, systemRole: "USER" };
const PLAYER: TestActor = { actorId: ID.player, systemRole: "USER" };

const URL = "/api/v1/me/campaign-imports";
/** Building a whole campaign writes every entry through its module. */
const BUILD_MS = 60_000;

type CampaignImportAnswer = {
  id: string;
  campaignId: string | null;
  contentType: string;
  status: string;
  partSizeBytes: number;
  preview: { campaign?: { name: string; ruleset: { code: string; editionYear: number } | null; files: { file: string; records: number }[] } } | null;
  result: {
    entries: { file?: string; name: string; outcome: string; error: { code: string; reason: string | null } | null; issues: { path: string; code: string }[] }[];
    files?: { file: string; written: number; skipped: number; failed: number }[];
    mediaFiles: number;
  } | null;
  failure: string | null;
};

describe("a campaign from an export", () => {
  const pool = createPgPool(TEST_DB_URL);
  const db = createDrizzleDb(pool);
  const storage = new InMemoryStorage();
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

  async function exportZip(): Promise<Buffer> {
    const response = await session.injectAs(GM, { method: "POST", url: `/api/v1/campaigns/${ID.campaign}/exports`, payload: { includeMedia: true } });

    expect(response.statusCode).toBe(202);
    await runDurableHandlers();
    const [row] = await db.select().from(campaignExports).where(eq(campaignExports.id, response.json<{ id: string }>().id));

    expect(row).toMatchObject({ status: "READY" });
    const chunks: Buffer[] = [];

    for await (const chunk of await storage.getStream(row?.storageKey ?? "")) chunks.push(chunk as Buffer);
    return Buffer.concat(chunks);
  }

  /** Announces, sends and completes the ZIP; answers the checked import. */
  async function upload(actor: TestActor, file: Buffer): Promise<CampaignImportAnswer> {
    const created = await session.injectAs(actor, {
      method: "POST",
      url: URL,
      payload: { fileName: "export.zip", mimeType: "application/zip", sizeBytes: file.length },
    });

    expect(created.statusCode).toBe(201);
    const { id, partSizeBytes } = created.json<CampaignImportAnswer>();

    for (let part = 0; part * partSizeBytes < file.length; part += 1) {
      const sent = await session.injectAs(actor, {
        method: "PUT",
        url: `${URL}/${id}/parts/${part + 1}`,
        headers: { "content-type": "application/octet-stream" },
        payload: file.subarray(part * partSizeBytes, (part + 1) * partSizeBytes),
      });

      expect(sent.statusCode).toBe(200);
    }
    expect((await session.injectAs(actor, { method: "POST", url: `${URL}/${id}/complete` })).statusCode).toBe(202);
    await runDurableHandlers();
    return get(actor, id);
  }

  async function get(actor: TestActor, id: string): Promise<CampaignImportAnswer> {
    const response = await session.injectAs(actor, { method: "GET", url: `${URL}/${id}` });

    expect(response.statusCode).toBe(200);
    return response.json<CampaignImportAnswer>();
  }

  /** Assets of the campaign by type (content with its row; bare assets of the seed count too). */
  async function assetTypesOf(campaignId: string): Promise<Record<string, number>> {
    const rows = await db
      .select({ type: assets.assetType })
      .from(assets)
      .where(and(eq(assets.campaignId, campaignId), isNull(assets.deletedAt)));

    return rows.reduce<Record<string, number>>((counts, row) => ({ ...counts, [row.type]: (counts[row.type] ?? 0) + 1 }), {});
  }

  beforeAll(async () => {
    session = buildTestApp({ publicPorts: { storagePort: storage } });
    await session.app.ready();
  });

  beforeEach(async () => {
    storage.clear();
    await seedFullCampaign(db);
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

  it(
    "checks what the export holds, creates the campaign read-only and builds every kind into it",
    async () => {
      const checked = await upload(EDITOR, await exportZip());

      expect(checked).toMatchObject({ status: "CHECKED", campaignId: null, contentType: "campaign" });
      const holds = checked.preview?.campaign;

      expect(holds?.name).toBeTruthy();
      expect(holds?.ruleset).toMatchObject({ editionYear: 2024 });
      expect(holds?.files.map((file) => file.file)).toEqual(expect.arrayContaining(["locations", "npcs", "storylines", "storyline-sections", "flags", "asset-links"]));

      const confirmed = await session.injectAs(EDITOR, {
        method: "POST",
        url: `${URL}/${checked.id}/confirm`,
        payload: { name: "Test Import Kampagne", rulesetId: ID.ruleset },
      });

      expect(confirmed.statusCode).toBe(202);
      const campaignId = confirmed.json<CampaignImportAnswer>().campaignId as string;

      // While the worker builds it, nothing else writes (and the campaign says why).
      const whileBuilding = await session.injectAs(EDITOR, { method: "GET", url: `/api/v1/campaigns/${campaignId}` });

      expect(whileBuilding.json()).toMatchObject({ name: "Test Import Kampagne", readOnly: "IMPORTING" });
      const refused = await session.injectAs(EDITOR, {
        method: "POST",
        url: `/api/v1/campaigns/${campaignId}/locations`,
        payload: { name: "Test Zwischendurch", type: "CITY" },
      });

      expect(refused.statusCode).toBe(409);
      expect(refused.json()).toMatchObject({ error: { details: { reason: "campaignReadOnly", readOnly: "IMPORTING" } } });

      await runDurableHandlers();
      const done = await get(EDITOR, checked.id);

      expect(done.status).toBe("DONE");
      const failed = done.result?.files?.filter((file) => file.failed > 0) ?? [];

      // Every refused entry names its kind and why, so a failure here says what broke.
      expect({ failed, entries: done.result?.entries.filter((entry) => entry.outcome === "FAILED") }).toEqual({ failed: [], entries: [] });

      // Every record of the export is written (or skipped where what it names didn't come along).
      const outcomeOf = new Map(done.result?.files?.map((file) => [file.file, file]));

      for (const { file, records } of holds?.files ?? []) {
        const outcome = outcomeOf.get(file);

        expect({ file, handled: (outcome?.written ?? 0) + (outcome?.skipped ?? 0) }).toEqual({ file, handled: records });
      }
      const built = await assetTypesOf(campaignId);
      const recordsOf = (file: string) => holds?.files.find((item) => item.file === file)?.records ?? 0;

      expect(built).toMatchObject({
        LOCATION: recordsOf("locations"),
        NPC: recordsOf("npcs"),
        STORYLINE: recordsOf("storylines"),
        STORYLINE_SECTION: recordsOf("storyline-sections"),
        CLASS: recordsOf("classes"),
        SUBCLASS: recordsOf("subclasses"),
        PLAYLIST: recordsOf("playlists"),
      });
      expect(done.result?.files?.find((file) => file.file === "flags")).toMatchObject({ written: recordsOf("flags") });

      // Ways come once their scenes are there, naming the new scenes and the new story flag.
      const [sourceStoryline] = await db.select().from(storylines).where(eq(storylines.campaignId, ID.campaign));
      const [builtStoryline] = await db.select().from(storylines).where(eq(storylines.campaignId, campaignId));
      const builtScenes = new Set((await db.select({ id: storylineSections.id }).from(storylineSections).where(eq(storylineSections.campaignId, campaignId))).map((row) => row.id));
      const [builtFlag] = await db.select({ id: campaignFlags.id }).from(campaignFlags).where(eq(campaignFlags.campaignId, campaignId));

      const ways = (builtStoryline?.connections ?? []) as { fromSectionId: string; toSectionId: string }[];

      expect(ways).toHaveLength((sourceStoryline?.connections as unknown[] | undefined)?.length ?? -1);
      for (const way of ways) {
        expect(builtScenes.has(way.fromSectionId) && builtScenes.has(way.toSectionId)).toBe(true);
      }
      expect(JSON.stringify(builtStoryline?.connections)).toContain(builtFlag?.id ?? "no flag");

      const after = await session.injectAs(EDITOR, { method: "GET", url: `/api/v1/campaigns/${campaignId}` });

      expect(after.json()).toMatchObject({ readOnly: null });
      const [owner] = await db.select({ ownerUserId: campaigns.ownerUserId }).from(campaigns).where(eq(campaigns.id, campaignId));

      expect(owner?.ownerUserId).toBe(ID.editor);
      // The campaign's own content imports don't list the import that built it.
      const ownList = await session.injectAs(EDITOR, { method: "GET", url: `/api/v1/campaigns/${campaignId}/imports` });

      expect(ownList.json()).toEqual({ data: [] });
    },
    BUILD_MS,
  );

  it(
    "waits with an entry its rules refuse without content of a later kind and creates it once that is there",
    async () => {
      const { imports } = appContainerOf(session.app).dependencies.require<ImportExportModuleDependencies>(IMPORT_EXPORT_MODULE_DEPENDENCIES);
      const exampleOf = (file: string) => structuredClone(imports.types().find((type) => type.file === file)?.example ?? {});
      const spellAssetId = "e9000000-0000-4000-8000-000000000001";
      // The feature's one choice offers only the spell, written after features: required, so it waits.
      const feature = {
        ...exampleOf("features"),
        assetId: "e9000000-0000-4000-8000-000000000002",
        featureType: "RULE",
        choices: [
          {
            key: "pick",
            choiceType: "ASSET",
            minimumSelections: 1,
            maximumSelections: 1,
            displayOrder: 0,
            options: [{ code: "one", label: "One", linkedAssetId: spellAssetId }],
          },
        ],
      };
      const spell = { ...exampleOf("spells"), assetId: spellAssetId };
      const zip = Buffer.from(
        zipSync({
          "manifest.json": strToU8(
            JSON.stringify({
              format: "questaria.campaign-export",
              formatVersion: 1,
              campaign: { name: "Test Wartet", ruleset: { code: "dnd5e-2024", editionYear: 2024 } },
              files: [],
            }),
          ),
          "data/features.json": strToU8(JSON.stringify([feature])),
          "data/spells.json": strToU8(JSON.stringify([spell])),
        }),
      );
      const checked = await upload(EDITOR, zip);

      expect(checked.status).toBe("CHECKED");
      const confirmed = await session.injectAs(EDITOR, {
        method: "POST",
        url: `${URL}/${checked.id}/confirm`,
        payload: { name: "Test Wartet", rulesetId: ID.ruleset },
      });

      expect(confirmed.statusCode).toBe(202);
      const campaignId = confirmed.json<CampaignImportAnswer>().campaignId as string;

      await runDurableHandlers();
      const done = await get(EDITOR, checked.id);

      expect({ files: done.result?.files, entries: done.result?.entries }).toMatchObject({ files:
        expect.arrayContaining([
          { file: "features", written: 1, skipped: 0, failed: 0 },
          { file: "spells", written: 1, skipped: 0, failed: 0 },
        ]),
        entries: [],
      });
      const [builtSpell] = await db
        .select({ id: assets.id })
        .from(assets)
        .where(and(eq(assets.campaignId, campaignId), eq(assets.assetType, "SPELL")));
      const [builtFeature] = await db.select({ choices: features.choices }).from(features).where(eq(features.campaignId, campaignId));

      expect(JSON.stringify(builtFeature?.choices)).toContain(builtSpell?.id ?? "no spell");
    },
    BUILD_MS,
  );

  it("refuses a campaign beyond the plan and leaves nothing behind", async () => {
    const checked = await upload(GM, await exportZip());
    const before = await db.select({ id: campaigns.id }).from(campaigns);
    const refused = await session.injectAs(GM, {
      method: "POST",
      url: `${URL}/${checked.id}/confirm`,
      payload: { name: "Test Zu Viel", rulesetId: ID.ruleset },
    });

    expect(refused.statusCode).toBe(409);
    expect(refused.json()).toMatchObject({ error: { details: { reason: "campaignLimit" } } });
    expect(await db.select({ id: campaigns.id }).from(campaigns)).toHaveLength(before.length);
    expect(await get(GM, checked.id)).toMatchObject({ status: "CHECKED", campaignId: null });
  });

  it("deletes the campaign again when building it fails", async () => {
    const checked = await upload(EDITOR, await exportZip());
    const confirmed = await session.injectAs(EDITOR, {
      method: "POST",
      url: `${URL}/${checked.id}/confirm`,
      payload: { name: "Test Scheitert", rulesetId: ID.ruleset },
    });
    const campaignId = confirmed.json<CampaignImportAnswer>().campaignId as string;

    // The file is gone before the worker reads it.
    const [row] = await db.select().from(campaignImports).where(eq(campaignImports.id, checked.id));

    await storage.delete(row?.storageKey ?? "");
    await runDurableHandlers();

    expect(await get(EDITOR, checked.id)).toMatchObject({ status: "FAILED", campaignId: null });
    expect(await db.select().from(campaigns).where(eq(campaigns.id, campaignId))).toEqual([]);
  });

  it("keeps imports of whole campaigns to their account and refuses other files", async () => {
    const checked = await upload(EDITOR, await exportZip());

    expect((await session.injectAs(PLAYER, { method: "GET", url: `${URL}/${checked.id}` })).statusCode).toBe(404);
    expect((await session.injectAs(PLAYER, { method: "GET", url: URL })).json()).toEqual({ data: [] });
    expect((await session.injectAs(EDITOR, { method: "GET", url: URL })).json<{ data: { id: string }[] }>().data.map((item) => item.id)).toEqual([checked.id]);

    const json = await session.injectAs(EDITOR, {
      method: "POST",
      url: URL,
      payload: { fileName: "orte.json", mimeType: "application/json", sizeBytes: 10 },
    });

    expect(json.statusCode).toBe(400);
    // One at a time per account.
    const second = await session.injectAs(EDITOR, {
      method: "POST",
      url: URL,
      payload: { fileName: "export.zip", mimeType: "application/zip", sizeBytes: 10 },
    });

    expect(second.statusCode).toBe(409);
    expect(second.json()).toMatchObject({ error: { details: { reason: "importRunning" } } });
  });
});
