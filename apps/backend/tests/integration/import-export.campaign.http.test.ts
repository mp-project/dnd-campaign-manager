import { Readable } from "node:stream";

import { and, eq, isNull } from "drizzle-orm";
import { strToU8, zipSync } from "fflate";

import { createDrizzleDb, createPgPool } from "#core/db/pool";
import {
  assetLinks,
  assets,
  backgrounds,
  campaignExports,
  campaignFlags,
  campaignImports,
  campaignSettings,
  campaigns,
  characters,
  characterStates,
  chronicleEntries,
  eventOutbox,
  features,
  itemInstances,
  items,
  locationMarkers,
  reputationAccounts,
  reputationEntries,
  sessions,
  storylines,
  storylineSections,
} from "#core/db/schema";
import type { DomainEvent } from "#core/events/DomainEvent";
import { InMemoryStorage } from "#core/storage/inMemoryStorage";
import { appContainerOf } from "#src/app";
import { IMPORT_EXPORT_MODULE_DEPENDENCIES, type ImportExportModuleDependencies } from "#src/modules/import-export/index";
import { buildTestApp, type TestActor } from "#test/helpers/buildTestApp";
import { fillCampaignsButOne } from "#test/helpers/plans";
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

  /** A played and a called-off session beside the seed's invited one. */
  async function seedEndedSessions(): Promise<void> {
    const past = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
    const ended = [
      { asset: "d1000000-0000-4000-8000-000000000001", id: "d1000000-0000-4000-8000-000000000002", number: 2, title: "Played night" },
      { asset: "d1000000-0000-4000-8000-000000000003", id: "d1000000-0000-4000-8000-000000000004", number: 3, title: "Called off" },
    ];

    await db.insert(assets).values(
      ended.map((item) => ({
        id: item.asset,
        title: item.title,
        slug: item.title.toLowerCase().replace(" ", "-"),
        scope: "CAMPAIGN" as const,
        origin: "CUSTOM" as const,
        campaignId: ID.campaign,
        assetType: "SESSION" as const,
        status: "ACTIVE" as const,
      })),
    );
    await db.insert(sessions).values([
      {
        id: ended[0]!.id,
        campaignId: ID.campaign,
        assetId: ended[0]!.asset,
        number: 2,
        state: "PLAYED",
        startsAt: past,
        participantIds: [ID.player],
        attendeeIds: [ID.player],
        invitedAt: past,
        playedAt: past,
        playedMinutes: 180,
        recap: "The gate fell.",
        protocolShared: true,
      },
      { id: ended[1]!.id, campaignId: ID.campaign, assetId: ended[1]!.asset, number: 3, state: "CANCELLED", startsAt: past, invitedAt: past, cancelledAt: past },
    ]);
    await db.update(characters).set({ experience: 300 }).where(eq(characters.id, ID.character));
  }

  /** Settings, characters with their state and items, sessions, reputation and chronicle, as exported. */
  async function expectGameState(campaignId: string): Promise<void> {
    const [settings] = await db.select().from(campaignSettings).where(eq(campaignSettings.campaignId, campaignId));

    expect(settings?.reputation).toMatchObject({ enabled: true });

    const [character] = await db.select().from(characters).where(eq(characters.campaignId, campaignId));

    expect(character).toMatchObject({ playerId: null, experience: 300 });
    const [state] = await db.select().from(characterStates).where(eq(characterStates.characterId, character?.id ?? ""));

    expect(state?.state).toMatchObject({ hitPointLoss: 3, conditions: ["PRONE"], coins: { GP: 12 } });
    expect(await db.select().from(itemInstances).where(eq(itemInstances.campaignId, campaignId))).toHaveLength(1);

    const built = await db.select().from(sessions).where(eq(sessions.campaignId, campaignId));
    const byState = Object.fromEntries(built.map((row) => [row.state, row]));

    expect(Object.keys(byState).sort()).toEqual(["CANCELLED", "DRAFT", "PLAYED"]);
    expect(byState.DRAFT).toMatchObject({ participantIds: [], invitedAt: null });
    expect(byState.PLAYED).toMatchObject({ attendeeIds: [], playedMinutes: 180, recap: "The gate fell.", protocolShared: true });
    const [scene] = await db.select({ assetId: storylineSections.assetId }).from(storylineSections).where(and(eq(storylineSections.campaignId, campaignId), eq(storylineSections.kind, "START")));

    expect(byState.DRAFT?.startSectionAssetId).toBe(scene?.assetId);

    const accounts = await db.select().from(reputationAccounts).where(eq(reputationAccounts.campaignId, campaignId));
    const entries = await db.select().from(reputationEntries).where(eq(reputationEntries.campaignId, campaignId));
    const builtIds = new Set(entries.map((entry) => entry.id));

    expect(accounts).toHaveLength(2);
    expect(entries.map((entry) => entry.source).sort()).toEqual(["ENCOUNTER", "MANUAL", "MANUAL", "QUEST", "SHARE"]);
    expect(builtIds.has(entries.find((entry) => entry.source === "SHARE")?.causedByEntryId ?? "")).toBe(true);
    expect(builtIds.has(entries.find((entry) => entry.reversesEntryId)?.reversesEntryId ?? "")).toBe(true);
    const quest = entries.find((entry) => entry.source === "QUEST");
    const [questAsset] = await db.select({ campaignId: assets.campaignId }).from(assets).where(eq(assets.id, quest?.sourceAssetId ?? ""));

    expect(questAsset?.campaignId).toBe(campaignId);

    const [entry] = await db.select().from(chronicleEntries).where(eq(chronicleEntries.campaignId, campaignId));

    expect(entry).toMatchObject({ text: "The group reached the gate.", sessionId: byState.DRAFT?.id });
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
      await seedEndedSessions();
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

      await expectGameState(campaignId);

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
        effects: [{ key: "known", payload: { type: "GRANT", grantType: "SPELL", value: spellAssetId }, displayOrder: 0 }],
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
      const [builtFeature] = await db.select({ choices: features.choices, effects: features.effects }).from(features).where(eq(features.campaignId, campaignId));

      expect(JSON.stringify(builtFeature?.choices)).toContain(builtSpell?.id ?? "no spell");
      expect(JSON.stringify(builtFeature?.effects)).toContain(builtSpell?.id ?? "no spell");
    },
    BUILD_MS,
  );

  it(
    "brings a magic weapon along with the base chosen for it, and a background's items to choose from",
    async () => {
      const post = async (path: string, payload: object) => {
        const response = await session.injectAs(GM, { method: "POST", url: `/api/v1/campaigns/${ID.campaign}/${path}`, payload });

        expect({ path, status: response.statusCode, body: response.body }).toMatchObject({ status: 201 });
        return response.json<{ assetId: string }>();
      };
      const sword = await post("items", {
        name: "Test Longsword",
        category: "WEAPON",
        weaponCategory: "MARTIAL",
        weaponCombatType: "MELEE",
        damageDiceCount: 1,
        damageDiceFaces: 8,
        damageType: "SLASHING",
      });
      const blade = await post("items", {
        name: "Test Weapon +1",
        category: "MAGIC_ITEM",
        magicItemType: "WEAPON",
        rarity: "UNCOMMON",
        attunementMode: "NONE",
        magicBonus: 1,
        baseItem: { category: "WEAPON", itemAssetIds: [sword.assetId] },
      });

      await post("backgrounds", {
        name: "Test Recruit",
        abilityRule: { mode: "CHOOSE_2024", allowedAbilities: ["str", "dex", "con"] },
        equipmentOptions: [
          { code: "a", name: "Gear", optionType: "EQUIPMENT", entries: [{ key: "weapon", choiceFilter: { categories: [], toolCategories: [], itemAssetIds: [sword.assetId] } }] },
        ],
      });
      await post("item-instances", { itemDefinitionAssetId: blade.assetId, baseItemAssetId: sword.assetId });
      const checked = await upload(EDITOR, await exportZip());
      const confirmed = await session.injectAs(EDITOR, {
        method: "POST",
        url: `${URL}/${checked.id}/confirm`,
        payload: { name: "Test Grundlage", rulesetId: ID.ruleset },
      });
      const campaignId = confirmed.json<CampaignImportAnswer>().campaignId as string;

      await runDurableHandlers();
      const built = await db
        .select({ id: assets.id, title: assets.title })
        .from(assets)
        .where(and(eq(assets.campaignId, campaignId), eq(assets.assetType, "ITEM")));
      const idOf = (title: string) => built.find((row) => row.title === title)?.id ?? `no ${title}`;
      const [definition] = await db.select({ baseItem: items.baseItem }).from(items).where(eq(items.assetId, idOf("Test Weapon +1")));
      const instances = await db.select().from(itemInstances).where(eq(itemInstances.campaignId, campaignId));

      const [recruit] = await db
        .select({ equipmentOptions: backgrounds.equipmentOptions })
        .from(backgrounds)
        .innerJoin(assets, eq(assets.id, backgrounds.assetId))
        .where(and(eq(assets.campaignId, campaignId), eq(assets.title, "Test Recruit")));

      expect(definition?.baseItem).toMatchObject({ itemAssetIds: [idOf("Test Longsword")] });
      expect(recruit?.equipmentOptions).toMatchObject([{ entries: [{ choiceFilter: { itemAssetIds: [idOf("Test Longsword")] } }] }]);
      expect(instances).toContainEqual(expect.objectContaining({ itemAssetId: idOf("Test Weapon +1"), baseItemAssetId: idOf("Test Longsword") }));
    },
    BUILD_MS,
  );

  it("refuses a campaign beyond the plan and leaves nothing behind", async () => {
    await fillCampaignsButOne(db, GM.actorId, ID.ruleset);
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

  it(
    "goes on with a build cut off at its very end without writing any entry, part or file twice",
    async () => {
      await seedEndedSessions();
      const file = await exportZip();
      const checked = await upload(EDITOR, file);
      const confirmed = await session.injectAs(EDITOR, { method: "POST", url: `${URL}/${checked.id}/confirm`, payload: { name: "Test Fortgesetzt", rulesetId: ID.ruleset } });
      const campaignId = confirmed.json<CampaignImportAnswer>().campaignId as string;
      const [row] = await db.select().from(campaignImports).where(eq(campaignImports.id, checked.id));

      await runDurableHandlers();
      expect(await get(EDITOR, checked.id)).toMatchObject({ status: "DONE" });
      const count = async () => ({
        assets: await assetTypesOf(campaignId),
        links: (await db.select().from(assetLinks).where(eq(assetLinks.campaignId, campaignId))).length,
        flags: (await db.select().from(campaignFlags).where(eq(campaignFlags.campaignId, campaignId))).length,
        markers: (await db.select().from(locationMarkers).where(eq(locationMarkers.campaignId, campaignId))).length,
        instances: (await db.select().from(itemInstances).where(eq(itemInstances.campaignId, campaignId))).length,
        accounts: (await db.select().from(reputationAccounts).where(eq(reputationAccounts.campaignId, campaignId))).length,
        entries: (await db.select().from(reputationEntries).where(eq(reputationEntries.campaignId, campaignId))).length,
        chronicle: (await db.select().from(chronicleEntries).where(eq(chronicleEntries.campaignId, campaignId))).length,
      });
      const before = await count();

      // The worker died after the last entry, before it noted the import done: its job comes again.
      await storage.put({ key: row?.storageKey ?? "", stream: Readable.from([file]), contentType: "application/zip", contentLength: file.length });
      await db
        .update(campaignImports)
        .set({ status: "APPLYING", result: null, finishedAt: null, writeRuns: 1, heartbeatAt: new Date(Date.now() - 60 * 60 * 1000) })
        .where(eq(campaignImports.id, checked.id));
      await appContainerOf(session.app).schedules.list().find((task) => task.name === "import-export.imports.watch")?.run(new Date());
      await runDurableHandlers();

      const done = await get(EDITOR, checked.id);

      expect(done.status).toBe("DONE");
      expect(done.result?.entries.filter((entry) => entry.outcome === "FAILED")).toEqual([]);
      expect(await count()).toEqual(before);
      await expectGameState(campaignId);
    },
    BUILD_MS,
  );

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
