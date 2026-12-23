import { eq } from "drizzle-orm";

import { createDrizzleDb, createPgPool } from "#core/db/pool";
import { campaignImports, eventOutbox, notifications, rulesets, users } from "#core/db/schema";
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
  gm: "a0000000-0000-4000-8000-000000000002",
  admin: "a0000000-0000-4000-8000-000000000007",
} as const;

const AUTHOR: TestActor = { actorId: ID.author, systemRole: "USER" };
const GM: TestActor = { actorId: ID.gm, systemRole: "USER" };
const ADMIN: TestActor = { actorId: ID.admin, systemRole: "ADMIN" };

type Versioned = { id: string; assetId: string; name: string; version: number; assetVersion: number };
type FeatureBody = Versioned & { code: string; summary: string | null; releasedToPlayers: boolean };
type Install = {
  id: string;
  source: { kind: string; id: string; title: string };
  installed: { versionId: string; label: string } | null;
  available: { versionId: string; label: string; note: string | null } | null;
};
type PreviewEntry = {
  key: string;
  name: string;
  file?: string;
  status: string;
  match: { assetId: string; by: string } | null;
  suggested?: string;
  update?: { change: string; sourceFields: string[] | null; localChanges: { entityType: string; field: string }[] };
};
type Preview = {
  entries: PreviewEntry[];
  update?: { installId: string; from: string | null; to: string };
  dropped?: { assetId: string; name: string; file: string }[];
};

describe("updates of content a campaign took over", () => {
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

  const updates = () =>
    appContainerOf(session.app).dependencies.require<ImportExportModuleDependencies>(IMPORT_EXPORT_MODULE_DEPENDENCIES).updates;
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

  async function createGlobal(payload: Record<string, unknown>): Promise<FeatureBody> {
    const response = await globalContent(session.app).create(ADMIN, "FEATURE", {
      featureType: "PASSIVE",
      rulesetPolicy: "RESTRICTED",
      rulesetIds: [ID.ruleset],
      ...payload,
    });

    expect(response.statusCode).toBe(201);
    return response.json<FeatureBody>();
  }

  async function patch<T>(as: TestActor, url: string, item: Versioned, payload: Record<string, unknown>): Promise<T> {
    const response = await session.injectAs(as, {
      method: "PATCH",
      url,
      payload: { expectedVersion: item.version, expectedAssetVersion: item.assetVersion, ...payload },
    });

    expect({ status: response.statusCode, body: response.statusCode === 200 ? null : response.json() }).toEqual({ status: 200, body: null });
    return response.json<T>();
  }

  async function createIn<T>(as: TestActor, campaignId: string, path: string, payload: Record<string, unknown>): Promise<T> {
    const response = await session.injectAs(as, { method: "POST", url: `/api/v1/campaigns/${campaignId}/${path}`, payload });

    expect({ status: response.statusCode, body: response.statusCode === 201 ? null : response.json() }).toEqual({ status: 201, body: null });
    return response.json<T>();
  }

  async function catalog(campaignId: string): Promise<FeatureBody[]> {
    const response = await session.injectAs(GM, { method: "GET", url: `/api/v1/campaigns/${campaignId}/catalog/features` });

    expect(response.statusCode).toBe(200);
    return response.json<{ data: FeatureBody[] }>().data;
  }

  async function installs(campaignId: string): Promise<Install[]> {
    const response = await session.injectAs(GM, { method: "GET", url: `/api/v1/campaigns/${campaignId}/content-updates` });

    expect(response.statusCode).toBe(200);
    return response.json<{ data: Install[] }>().data;
  }

  /** Starts an update and lets the worker check it. */
  async function checkedUpdate(campaignId: string, installId: string): Promise<{ id: string; preview: Preview }> {
    const started = await session.injectAs(GM, { method: "POST", url: `/api/v1/campaigns/${campaignId}/content-updates/${installId}` });

    expect({ status: started.statusCode, body: started.statusCode === 202 ? null : started.json() }).toEqual({ status: 202, body: null });
    const id = started.json<{ id: string; contentType: string }>().id;

    expect(started.json()).toMatchObject({ contentType: "update", status: "CHECKING" });
    await runDurableHandlers();
    const [row] = await db.select().from(campaignImports).where(eq(campaignImports.id, id));

    expect(row?.status).toBe("CHECKED");
    return { id, preview: row?.preview as Preview };
  }

  async function confirm(campaignId: string, importId: string, actions: Record<string, string> = {}): Promise<void> {
    const response = await session.injectAs(GM, {
      method: "POST",
      url: `/api/v1/campaigns/${campaignId}/imports/${importId}/confirm`,
      payload: { strategy: "SKIP", actions },
    });

    expect(response.statusCode).toBe(202);
    await runDurableHandlers();
    const [row] = await db.select().from(campaignImports).where(eq(campaignImports.id, importId));

    expect(row?.status).toBe("DONE");
  }

  beforeAll(async () => {
    session = buildTestApp();
    await session.app.ready();
  });

  beforeEach(async () => {
    await db
      .insert(rulesets)
      .values({ id: ID.ruleset, code: "UPDATES_2024", editionYear: 2024, name: "Updates 2024", status: "ACTIVE", sourceReference: {}, licenseCode: "TEST" });
    await db.insert(users).values(
      [ID.author, ID.gm, ID.admin].map((id) => ({
        id,
        email: `${id}@example.test`,
        displayName: "Test Nutzer",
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

  it("offers a new official release and takes over what changed, keeping copies the campaign changed", async () => {
    const toughness = await createGlobal({ name: "Zähigkeit", code: "toughness", summary: "Alt" });
    const keen = await createGlobal({ name: "Scharfsinn", code: "keen", summary: "Alt" });

    await updates().release({ rulesetId: ID.ruleset, label: "2026.1", note: null, actorId: null });
    await runDurableHandlers();

    const campaign = await createCampaign(GM, "Test Offiziell", true);

    await runDurableHandlers();
    const [held] = await installs(campaign);

    expect(held).toMatchObject({ source: { kind: "OFFICIAL", id: ID.ruleset, title: "Updates 2024" }, installed: { label: "2026.1" }, available: null });

    // The campaign changes its copy of one feature.
    const copies = await catalog(campaign);
    const keenCopy = copies.find((feature) => feature.code === "keen") as FeatureBody;

    await patch(GM, `/api/v1/campaigns/${campaign}/features/${keenCopy.id}`, keenCopy, { summary: "Eigene Fassung" });

    // A new release changes both, adds one.
    for (const feature of [toughness, keen]) {
      const changed = await globalContent(session.app).update(ADMIN, "FEATURE", feature.id, {
        expectedVersion: feature.version,
        expectedAssetVersion: feature.assetVersion,
        summary: "Neu",
      });
      expect(changed.statusCode).toBe(200);
    }
    await createGlobal({ name: "Wachsamkeit", code: "alert" });
    await updates().release({ rulesetId: ID.ruleset, label: "2026.2", note: "Errata", actorId: null });
    await runDurableHandlers();

    const letters = await db.select().from(notifications).where(eq(notifications.userId, ID.gm));

    expect(letters).toEqual([
      expect.objectContaining({
        kind: "CONTENT_UPDATE",
        campaignId: campaign,
        messageKey: "notifications.letters.contentUpdateOfficial",
        params: { campaignName: "Test Offiziell", sourceTitle: "Updates 2024", versionLabel: "2026.2", note: "Errata", installedLabel: "2026.1", added: 1, changed: 2, removed: 0 },
      }),
    ]);
    expect((await installs(campaign))[0]).toMatchObject({ available: { label: "2026.2", note: "Errata" } });

    const { id, preview } = await checkedUpdate(campaign, held?.id as string);
    const entry = (name: string) => preview.entries.find((candidate) => candidate.name === name) as PreviewEntry;

    expect(preview.update).toEqual({ installId: held?.id, from: "2026.1", to: "2026.2" });
    expect(preview.dropped).toEqual([]);
    expect(entry("Wachsamkeit")).toMatchObject({ status: "NEW", suggested: "CREATE", update: { change: "NEW" } });
    expect(entry("Zähigkeit")).toMatchObject({ suggested: "OVERWRITE", update: { change: "CHANGED", localChanges: [] } });
    expect(entry("Zähigkeit").update?.sourceFields).toContain("summary");
    expect(entry("Scharfsinn")).toMatchObject({ suggested: "SKIP", update: { change: "CHANGED" } });
    expect(entry("Scharfsinn").update?.localChanges).toContainEqual({ entityType: "asset", field: "summary" });

    await confirm(campaign, id);

    const after = await catalog(campaign);
    const byCode = (code: string) => after.find((feature) => feature.code === code);

    expect(byCode("toughness")).toMatchObject({ summary: "Neu" });
    expect(byCode("keen")).toMatchObject({ summary: "Eigene Fassung" });
    expect(byCode("alert")).toMatchObject({ releasedToPlayers: true });
    expect((await installs(campaign))[0]).toMatchObject({ installed: { label: "2026.2" }, available: null });

    const again = await session.injectAs(GM, { method: "POST", url: `/api/v1/campaigns/${campaign}/content-updates/${held?.id}` });

    expect(again.statusCode).toBe(409);
    expect(again.json()).toMatchObject({ error: { details: { reason: "noUpdate" } } });
  });

  it("offers an approved package version, names dropped entries, and tells where copies came from", async () => {
    const source = await createCampaign(AUTHOR, "Test Quelle");
    const harbour = await createIn<Versioned>(AUTHOR, source, "locations", { name: "Test Hafen", type: "CITY" });
    const innkeeper = await createIn<Versioned>(AUTHOR, source, "npcs", { name: "Test Wirt", locationAssetId: harbour.assetId });
    const messenger = await createIn<Versioned>(AUTHOR, source, "npcs", { name: "Test Bote" });

    const submitted = await session.injectAs(AUTHOR, {
      method: "POST",
      url: `/api/v1/campaigns/${source}/marketplace/packages`,
      payload: {
        kind: "CONTENT",
        license: { code: "QUESTARIA", attribution: null },
        rightsConfirmed: true,
        title: "Test Hafenpaket",
        summary: "Ein Hafen",
        language: "de",
        label: "1.0",
        assetIds: [innkeeper.assetId, messenger.assetId],
      },
    });

    expect(submitted.statusCode).toBe(202);
    const packageId = submitted.json<{ id: string; versions: { id: string }[] }>().id;

    await runDurableHandlers();
    await review().approve(submitted.json<{ versions: { id: string }[] }>().versions[0]?.id as string);
    await runDurableHandlers();

    const target = await createCampaign(GM, "Test Ziel");
    const adoption = await session.injectAs(GM, {
      method: "POST",
      url: `/api/v1/campaigns/${target}/marketplace/adoptions`,
      payload: { packageId },
    });

    expect(adoption.statusCode).toBe(202);
    await runDurableHandlers();
    await confirm(target, adoption.json<{ id: string }>().id);

    const [held] = await installs(target);

    expect(held).toMatchObject({ source: { kind: "PACKAGE", id: packageId, title: "Test Hafenpaket" }, installed: { label: "1.0" }, available: null });

    // The adopting campaign renames its copy of the innkeeper.
    const people = (await session.injectAs(GM, { method: "GET", url: `/api/v1/campaigns/${target}/npcs` })).json<{ data: Versioned[] }>().data;
    const places = (await session.injectAs(GM, { method: "GET", url: `/api/v1/campaigns/${target}/locations` })).json<{ data: Versioned[] }>().data;
    const innCopy = people.find((person) => person.name === "Test Wirt") as Versioned;
    const harbourCopy = places[0] as Versioned;
    const innDetail = (await session.injectAs(GM, { method: "GET", url: `/api/v1/campaigns/${target}/npcs/${innCopy.id}` })).json<Versioned>();

    await patch(GM, `/api/v1/campaigns/${target}/npcs/${innCopy.id}`, innDetail, { name: "Test Wirtin" });

    const origins = await session.injectAs(GM, {
      method: "POST",
      url: `/api/v1/campaigns/${target}/content-origins`,
      payload: { assetIds: [innCopy.assetId, harbourCopy.assetId] },
    });

    expect(origins.statusCode).toBe(200);
    expect(origins.json<{ data: unknown[] }>().data).toEqual(
      expect.arrayContaining([
        { assetId: innCopy.assetId, source: { kind: "PACKAGE", id: packageId, title: "Test Hafenpaket", library: false, official: false }, versionLabel: "1.0", changed: true },
        { assetId: harbourCopy.assetId, source: { kind: "PACKAGE", id: packageId, title: "Test Hafenpaket", library: false, official: false }, versionLabel: "1.0", changed: false },
      ]),
    );

    // Version 1.1 changes the place and the innkeeper and leaves the messenger out.
    const harbourNow = (await session.injectAs(AUTHOR, { method: "GET", url: `/api/v1/campaigns/${source}/locations/${harbour.id}` })).json<Versioned>();
    const innNow = (await session.injectAs(AUTHOR, { method: "GET", url: `/api/v1/campaigns/${source}/npcs/${innkeeper.id}` })).json<Versioned>();

    await patch(AUTHOR, `/api/v1/campaigns/${source}/locations/${harbour.id}`, harbourNow, { epithet: "Perle der Küste" });
    await patch(AUTHOR, `/api/v1/campaigns/${source}/npcs/${innkeeper.id}`, innNow, { epithet: "Der Freundliche" });

    const next = await session.injectAs(AUTHOR, {
      method: "POST",
      url: `/api/v1/campaigns/${source}/marketplace/packages`,
      payload: {
        packageId,
        kind: "CONTENT",
        rightsConfirmed: true,
        license: { code: "QUESTARIA", attribution: null },
        title: "Test Hafenpaket",
        summary: "Ein Hafen",
        language: "de",
        label: "1.1",
        changelog: "Beinamen",
        assetIds: [innkeeper.assetId],
      },
    });

    expect(next.statusCode).toBe(202);
    await runDurableHandlers();
    const versionId = next.json<{ versions: { id: string; label: string }[] }>().versions.find((version) => version.label === "1.1")?.id as string;

    await review().approve(versionId);
    await runDurableHandlers();

    const letters = await db.select().from(notifications).where(eq(notifications.userId, ID.gm));

    expect(letters).toEqual([
      expect.objectContaining({ kind: "CONTENT_UPDATE", messageKey: "notifications.letters.contentUpdatePackage", campaignId: target }),
    ]);
    expect((await installs(target))[0]).toMatchObject({ available: { label: "1.1", note: "Beinamen" } });

    const { id, preview } = await checkedUpdate(target, held?.id as string);
    const entry = (name: string) => preview.entries.find((candidate) => candidate.name === name) as PreviewEntry;

    expect(preview.update).toMatchObject({ from: "1.0", to: "1.1" });
    expect(preview.dropped).toEqual([expect.objectContaining({ name: "Test Bote", file: "npcs" })]);
    expect(entry("Test Hafen")).toMatchObject({ suggested: "OVERWRITE", update: { change: "CHANGED", localChanges: [] } });
    expect(entry("Test Wirt")).toMatchObject({ suggested: "SKIP", update: { change: "CHANGED" } });

    // The person may still take the new version over the local rename.
    await confirm(target, id, { [entry("Test Wirt").key]: "OVERWRITE" });

    const after = (await session.injectAs(GM, { method: "GET", url: `/api/v1/campaigns/${target}/npcs` })).json<{ data: { name: string }[] }>().data;

    expect(after.map((person) => person.name).sort()).toEqual(["Test Bote", "Test Wirt"]);
    expect((await installs(target))[0]).toMatchObject({ installed: { label: "1.1" }, available: null });

    const originsAfter = await session.injectAs(GM, {
      method: "POST",
      url: `/api/v1/campaigns/${target}/content-origins`,
      payload: { assetIds: [innCopy.assetId] },
    });

    expect(originsAfter.json()).toEqual({
      data: [{ assetId: innCopy.assetId, source: expect.objectContaining({ kind: "PACKAGE" }), versionLabel: "1.1", changed: false }],
    });
  });
});
