import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { buffer } from "node:stream/consumers";

import { and, eq, isNull } from "drizzle-orm";
import sharp from "sharp";
import { ZipFile } from "yazl";

import { createDrizzleDb, createPgPool } from "#core/db/pool";
import { assetMedia, assets, assetTranslations, entityChangeEvents, features, mediaFiles, rulesets, spellLists, spells, tags, users } from "#core/db/schema";
import type { DatasetImportReport } from "#src/modules/import-export/index";
import { defaultAppModules } from "#src/modules/index";
import { type ContentImporter, type ContentImportRequest, createContentImportModule } from "#src/modules/official/contentImport";
import { buildTestApp, type TestActor } from "#test/helpers/buildTestApp";

const TEST_DB_URL =
  process.env.TEST_DATABASE_URL ?? "postgres://postgres:postgres@127.0.0.1:5321/dnd_campaign_manager_test";

const ID = {
  ruleset: "10000000-0000-4000-8000-000000002014",
  admin: "a0000000-0000-4000-8000-000000000007",
  player: "a0000000-0000-4000-8000-000000000001",
} as const;
const ADMIN: TestActor = { actorId: ID.admin, systemRole: "ADMIN" };
const ADMIN_EMAIL = "admin@example.test";
const PLAYER_EMAIL = "player@example.test";

type Spell = { german?: string; id: string; name: string; level?: number; picture?: string; lists?: string[] };

describe("importing content from files as an account", () => {
  const pool = createPgPool(TEST_DB_URL);
  const db = createDrizzleDb(pool);
  let session: ReturnType<typeof buildTestApp>;
  let importer: ContentImporter;
  let directory: string;

  beforeAll(async () => {
    session = buildTestApp({
      modules: [
        ...defaultAppModules,
        createContentImportModule(defaultAppModules, (ready) => {
          importer = ready;
        }),
      ],
    });
    await session.app.ready();
    directory = await mkdtemp(join(tmpdir(), "content-import-"));
  });

  beforeEach(async () => {
    await db.insert(rulesets).values({
      id: ID.ruleset,
      code: "OFFICIAL_2014",
      name: "Regeln 2014",
      editionYear: 2014,
      status: "ACTIVE",
      sourceReference: {},
      licenseCode: "TEST",
    });
    await db.insert(users).values(
      [
        { id: ID.admin, email: ADMIN_EMAIL, systemRole: "ADMIN" as const },
        { id: ID.player, email: PLAYER_EMAIL, systemRole: "USER" as const },
      ].map((user) => ({ ...user, displayName: "User", status: "ACTIVE" as const, emailVerifiedAt: new Date() })),
    );
  });

  afterAll(async () => {
    await rm(directory, { recursive: true, force: true });
    await session.app.close();
    await pool.end();
  });

  /** A ZIP in the export format: one spell list and these spells, a picture being a colour, a feature "Alert" and `more` kinds. */
  async function dataset(list: Spell[], featureId?: string, more: Record<string, unknown[]> = {}): Promise<string> {
    const zip = new ZipFile();
    const colours = [...new Set(list.flatMap((spell) => (spell.picture ? [spell.picture] : [])))];
    const media = colours.map((colour) => {
      const id = `${colour.repeat(2).slice(0, 8)}-0000-4000-8000-000000000000`;

      return { colour, id, file: `media/${id}/picture.png` };
    });
    const files = {
      features: featureId ? [{ id: featureId, asset: { title: "Alert", status: "ACTIVE" }, code: "alert", featureType: "PASSIVE" }] : [],
      "spell-lists": [{ id: "list-wizard", asset: { title: "Wizard", status: "ACTIVE" }, code: "wizard", spellIds: list.map((spell) => spell.id) }],
      spells: list.map((spell) => ({
        id: spell.id,
        asset: {
          title: spell.name,
          summary: "A spell",
          status: "ACTIVE",
          license: { code: "SRD_5_1", attribution: null },
          language: "en",
          ...(spell.german === undefined
            ? {}
            : { translations: spell.german ? { de: { title: spell.german, summary: null, texts: { description: "Licht." } } } : {} }),
        },
        tags: ["SRD 5.1"],
        code: spell.name.toLowerCase(),
        level: spell.level ?? 1,
        school: "EVOCATION",
        castingTimeType: "ACTION",
        castingTimeAmount: 1,
        isRitual: false,
        rangeType: "SELF",
        requiresConcentration: false,
        durationType: "INSTANTANEOUS",
        componentVerbal: true,
        componentSomatic: false,
        componentMaterial: false,
        description: "Light.",
        media: media
          .filter(({ colour }) => colour === spell.picture)
          .map(({ id }) => ({ mediaId: id, role: "COVER", isPrimary: true, visibility: "WITH_ASSET", altText: spell.name, title: null, caption: null, displayOrder: 0 })),
      })),
      "media-files": media.map(({ id, file }) => ({ id, scope: "CAMPAIGN", file, originalName: "picture.png", mimeType: "image/png", sizeBytes: 1, title: null, altText: null })),
      ...more,
    };

    zip.addBuffer(Buffer.from(JSON.stringify({ format: "questaria.campaign-export", formatVersion: 1, files: {}, mediaFiles: media.length, systemReferences: [] })), "manifest.json");
    for (const [name, records] of Object.entries(files)) zip.addBuffer(Buffer.from(JSON.stringify(records)), `data/${name}.json`);
    for (const { colour, file } of media) {
      zip.addBuffer(await sharp({ create: { width: 8, height: 8, channels: 3, background: `#${colour}` } }).png().toBuffer(), file);
    }
    zip.end();
    const path = join(directory, `${Math.random().toString(36).slice(2)}.zip`);

    await writeFile(path, await buffer(zip.outputStream));
    return path;
  }

  async function run(list: Spell[], options: Partial<ContentImportRequest> = {}): Promise<DatasetImportReport> {
    const reports: DatasetImportReport[] = [];

    await importer({
      email: ADMIN_EMAIL,
      target: { kind: "workbench", rulesetCode: "OFFICIAL_2014" },
      files: [await dataset(list)],
      overwrite: false,
      check: false,
      progress: () => {},
      done: (_file, report) => reports.push(report),
      ...options,
    });
    return reports[0] as DatasetImportReport;
  }

  const namesOf = (entries: { name: string }[]) => entries.map((entry) => entry.name).sort();
  const active = () => db.select().from(assets).where(isNull(assets.deletedAt));
  const spellRow = async (name: string) =>
    (await db.select({ asset: assets, spell: spells }).from(spells).innerJoin(assets, eq(assets.id, spells.assetId)).where(and(eq(assets.title, name), isNull(assets.deletedAt))))[0];
  const pictureOf = async (assetId: string) =>
    (await db.select().from(assetMedia).where(and(eq(assetMedia.assetId, assetId), isNull(assetMedia.deletedAt)))).map((row) => row.mediaId);

  const BOTH: Spell[] = [
    { id: "srd-en-light", name: "Light", picture: "ff0000" },
    { id: "srd-en-spark", name: "Spark", picture: "ff0000" },
  ];

  it("sets the workbench up, creates everything as the account and writes nothing new on a second run", async () => {
    expect(await run(BOTH, { check: true })).toMatchObject({ failed: [], created: [{}, {}, {}], updated: [] });
    expect(await active()).toEqual([]);

    const first = await run(BOTH);

    expect(first).toMatchObject({ created: [{}, {}, {}], failed: [], notes: [], mediaFiles: 1 });
    const light = await spellRow("Light");

    expect(light?.asset).toMatchObject({ createdBy: ID.admin, updatedBy: ID.admin, license: { code: "SRD_5_1" } });
    expect(await pictureOf(light?.asset.id as string)).toHaveLength(1);
    expect(await db.select().from(tags)).toHaveLength(1);
    const events = await db.$count(entityChangeEvents);

    const second = await run(BOTH);

    expect(second).toMatchObject({ created: [], updated: [], unchanged: [{}, {}, {}], kept: [], failed: [], mediaFiles: 0 });
    expect(await db.$count(entityChangeEvents)).toBe(events);
  });

  it("updates what changed in the file, its picture too, and stays in step with it", async () => {
    await run(BOTH);
    const next: Spell[] = [{ ...(BOTH[0] as Spell), level: 3, picture: "00ff00" }, BOTH[1] as Spell, { id: "srd-en-new", name: "New" }];
    const before = await pictureOf((await spellRow("Light"))?.asset.id as string);
    const report = await run(next);

    expect(namesOf(report.created)).toEqual(["New"]);
    expect(namesOf(report.updated)).toContain("Light");
    expect(namesOf(report.unchanged)).toContain("Spark");
    const light = await spellRow("Light");

    expect(light?.spell.level).toBe(3);
    const after = await pictureOf(light?.asset.id as string);

    expect(after).toHaveLength(1);
    expect(after).not.toEqual(before);
    expect(await db.$count(mediaFiles)).toBe(2);
    expect(await run(next)).toMatchObject({ created: [], updated: [], kept: [] });
  });

  it("keeps content changed, archived or deleted in the app until it is told to overwrite it", async () => {
    await run(BOTH);
    const light = await spellRow("Light");
    const url = (row: typeof light) => `/api/v1/campaigns/${row?.asset.campaignId}/spells/${row?.spell.id}`;
    const changed = await session.injectAs(ADMIN, {
      method: "PATCH",
      url: url(light),
      payload: { level: 9, expectedVersion: light?.spell.version, expectedAssetVersion: light?.asset.version },
    });

    expect(changed.statusCode).toBe(200);
    const [list] = await db.select({ asset: assets, list: spellLists }).from(spellLists).innerJoin(assets, eq(assets.id, spellLists.assetId));
    const archived = await session.injectAs(ADMIN, {
      method: "DELETE",
      url: `/api/v1/campaigns/${list?.asset.campaignId}/spell-lists/${list?.list.id}?expectedAssetVersion=${list?.asset.version}`,
    });

    await db.update(assets).set({ deletedAt: new Date() }).where(eq(assets.title, "Spark"));
    expect(archived.statusCode).toBeLessThan(300);
    const kept = await run(BOTH);

    expect(kept.kept).toContainEqual({ file: "spells", name: "Light", reason: "CHANGED", fields: ["spell.level"] });
    expect(kept.kept).toContainEqual({ file: "spell-lists", name: "Wizard", reason: "ARCHIVED", fields: [] });
    expect(kept.kept).toContainEqual({ file: "spells", name: "Spark", reason: "DELETED", fields: [] });
    expect((await spellRow("Light"))?.spell.level).toBe(9);

    const forced = await run(BOTH, { overwrite: true });

    expect(forced).toMatchObject({ kept: [{ name: "Wizard", reason: "ARCHIVED" }], created: [{ name: "Spark" }], failed: [] });
    expect((await spellRow("Light"))?.spell.level).toBe(1);
    expect((await run(BOTH)).kept).toMatchObject([{ name: "Wizard" }]);
  });

  it("keeps two languages apart that share a name, and shares their pictures", async () => {
    await run(BOTH);
    const german = await run([{ id: "srd-de-light", name: "Light", picture: "ff0000" }]);

    expect(namesOf(german.created)).toEqual(["Light"]);
    expect((await active()).filter((asset) => asset.title === "Light")).toHaveLength(2);
    expect(await db.$count(mediaFiles)).toBe(1);
  });

  it("brings the translations of the file, and changes and ends them with it", async () => {
    const light = { id: "srd-light", name: "Light", german: "Licht" };
    const stored = async () =>
      (await db.select().from(assetTranslations).where(isNull(assetTranslations.deletedAt))).map(({ language, title, texts }) => ({ language, title, texts }));

    await run([light]);
    expect(await stored()).toEqual([{ language: "de", title: "Licht", texts: { description: "Licht." } }]);
    expect(await run([light])).toMatchObject({ updated: [], kept: [] });

    expect(namesOf((await run([{ ...light, german: "Helles Licht" }])).updated)).toEqual(["Light"]);
    expect(await stored()).toMatchObject([{ title: "Helles Licht" }]);
    expect(namesOf((await run([{ ...light, german: "" }])).updated)).toEqual(["Light"]);
    expect(await stored()).toEqual([]);

    const row = await spellRow("Light");
    const byHand = await session.injectAs(ADMIN, {
      method: "PUT",
      url: `/api/v1/campaigns/${row?.asset.campaignId}/assets/${row?.asset.id}/translations/de`,
      payload: { expectedVersion: null, texts: { title: "Leuchten" } },
    });

    expect(byHand.statusCode).toBe(200);
    expect((await run([light])).kept).toMatchObject([{ name: "Light", reason: "CHANGED" }]);
    expect(await stored()).toMatchObject([{ title: "Leuchten" }]);
  });

  it("gives a feature whose code is taken in the workbench the next free one", async () => {
    const reports: DatasetImportReport[] = [];
    const files = [await dataset([], "srd-en-alert"), await dataset([], "srd-de-alert")];

    await run([], { files, done: (_file, report) => reports.push(report) });

    expect(reports.map((report) => report.failed)).toEqual([[], []]);
    expect((await db.select({ code: features.code }).from(features)).map((row) => row.code).sort()).toEqual(["alert", "alert-2"]);
  });

  it("finds the species and class of variants and subclasses again on a second run", async () => {
    const asset = (title: string) => ({ title, summary: "Test", status: "ACTIVE" });
    const more = {
      species: [
        {
          id: "srd-species-elf",
          asset: asset("Elf"),
          code: "elf",
          creatureType: "HUMANOID",
          lifespanMode: "RULESET_DEFAULT",
          sizeOptions: [{ size: "MEDIUM", isDefault: true }],
          movementModes: [{ mode: "WALK", distanceFeet: 30, isBase: true }],
          variantGroups: [{ code: "lineage", name: "Lineage", minimumSelections: 1, maximumSelections: 1, required: true, displayOrder: 0 }],
        },
      ],
      "species-variants": [{ id: "srd-variant-drow", asset: asset("Drow"), code: "drow", speciesId: "srd-species-elf", variantGroupCode: "lineage" }],
      classes: [
        {
          id: "srd-class-guard",
          asset: asset("Guard"),
          code: "guard",
          hitDie: "D10",
          firstLevelHitPoints: 10,
          fixedHitPointsPerLevel: 6,
          subclassSelectionLevel: 3,
          primaryAbilities: { combinationMode: "ALL", abilities: ["con"] },
          choices: [{ key: "subclass", level: 3, choiceType: "SUBCLASS", minimumSelections: 1, maximumSelections: 1, optionFilter: { assetTypes: ["SUBCLASS"] }, displayOrder: 0 }],
        },
      ],
      subclasses: [{ id: "srd-subclass-warden", asset: asset("Warden"), code: "warden", classId: "srd-class-guard" }],
    };
    const files = [await dataset([], undefined, more)];
    const reports: DatasetImportReport[] = [];
    const again = () => run([], { files, done: (_file, report) => reports.push(report) });

    await again();
    await again();

    expect(reports.map((report) => report.failed)).toEqual([[], []]);
    expect(namesOf(reports[0]?.created ?? [])).toEqual(["Drow", "Elf", "Guard", "Warden", "Wizard"]);
    expect(reports[1]).toMatchObject({ created: [], updated: [], kept: [] });
  });

  it("refuses official places to everybody but administrators, and unknown accounts", async () => {
    await expect(run(BOTH, { email: PLAYER_EMAIL })).rejects.toThrow("Only administrators");
    await expect(run(BOTH, { email: "nobody@example.test" })).rejects.toThrow("no active account");
    expect(await active()).toEqual([]);
  });
});
