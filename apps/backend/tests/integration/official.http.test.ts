import { eq } from "drizzle-orm";

import { createDrizzleDb, createPgPool } from "#core/db/pool";
import { assetOrigins, campaignImports, campaigns, mediaFiles, rulesets, users } from "#core/db/schema";
import { buildTestApp, type TestActor } from "#test/helpers/buildTestApp";
import { runDurableHandlers } from "#test/helpers/durableHandlers";
import { sendMediaUpload } from "#test/helpers/mediaUpload";
import { globalContent } from "#test/helpers/globalContent";

const TEST_DB_URL =
  process.env.TEST_DATABASE_URL ??
  "postgres://postgres:postgres@127.0.0.1:5321/dnd_campaign_manager_test";

const ID = {
  ruleset: "10000000-0000-4000-8000-000000002024",
  gm: "a0000000-0000-4000-8000-000000000001",
  admin: "a0000000-0000-4000-8000-000000000007",
  maintainer: "a0000000-0000-4000-8000-000000000008",
} as const;

const GM: TestActor = { actorId: ID.gm, systemRole: "USER" };
const ADMIN: TestActor = { actorId: ID.admin, systemRole: "ADMIN" };
const MAINTAINER: TestActor = { actorId: ID.maintainer, systemRole: "SYSTEM_MAINTAINER" };

type Feature = { id: string; assetId: string; code: string; summary: string | null; version: number; assetVersion: number };
type Changes = { since: { label: string } | null; entries: { file: string; name: string; change: string; fields: string[] }[]; unchanged: number };
type PreviewEntry = { name: string; status: string; suggested?: string; update?: { change: string; sourceFields: string[] | null } };

type OfficialRuleset = { id: string; code: string; workbench: { campaignId: string; slug: string; name: string } | null };

describe("official workbenches", () => {
  const pool = createPgPool(TEST_DB_URL);
  const db = createDrizzleDb(pool);
  let session: ReturnType<typeof buildTestApp>;

  const officialRulesets = async (actor: TestActor) =>
    session.injectAs(actor, { method: "GET", url: "/api/v1/official/rulesets" });

  async function setUp(actor: TestActor = ADMIN) {
    return session.injectAs(actor, { method: "POST", url: "/api/v1/official/workbenches", payload: { rulesetId: ID.ruleset } });
  }

  beforeAll(async () => {
    session = buildTestApp();
    await session.app.ready();
  });

  beforeEach(async () => {
    await db.insert(rulesets).values({
      id: ID.ruleset,
      code: "OFFICIAL_2024",
      name: "Offiziell 2024",
      editionYear: 2024,
      status: "ACTIVE",
      sourceReference: {},
      licenseCode: "TEST",
    });
    await db.insert(users).values(
      [ID.gm, ID.admin, ID.maintainer].map((id) => ({
        id,
        email: `${id}@example.test`,
        displayName: "User",
        systemRole: id === ID.admin ? ("ADMIN" as const) : id === ID.maintainer ? ("SYSTEM_MAINTAINER" as const) : ("USER" as const),
        status: "ACTIVE" as const,
        emailVerifiedAt: new Date(),
      })),
    );
  });

  afterAll(async () => {
    await session.app.close();
    await pool.end();
  });

  it("sets up a workbench of the system account that takes over the global content with its origin", async () => {
    const feature = await globalContent(session.app).create(ADMIN, "FEATURE", {
      name: "Zähigkeit",
      code: "toughness",
      featureType: "PASSIVE",
      rulesetPolicy: "RESTRICTED",
      rulesetIds: [ID.ruleset],
    });
    expect(feature.statusCode).toBe(201);

    const created = await setUp();
    expect(created.statusCode).toBe(201);
    const workbench = created.json<{ campaignId: string; name: string }>();
    expect(workbench.name).toBe("Offiziell 2024");

    await runDurableHandlers(session.app, db);

    const [row] = await db.select().from(campaigns).where(eq(campaigns.id, workbench.campaignId));
    const [system] = await db.select().from(users).where(eq(users.systemRole, "SYSTEM"));
    expect(row).toMatchObject({ kind: "WORKBENCH", ownerUserId: system?.id });

    // Every administrator keeps it: a maintainer reads and writes its content like the one who set it up.
    const catalog = await session.injectAs(MAINTAINER, { method: "GET", url: `/api/v1/campaigns/${workbench.campaignId}/catalog/features` });
    expect(catalog.statusCode).toBe(200);
    const [copy] = catalog.json<{ data: { assetId: string; code: string }[] }>().data;
    expect(copy?.code).toBe("toughness");
    expect(
      await db.select({ originAssetId: assetOrigins.originAssetId }).from(assetOrigins).where(eq(assetOrigins.assetId, copy!.assetId)),
    ).toEqual([{ originAssetId: feature.json<{ assetId: string }>().assetId }]);

    const own = await session.injectAs(MAINTAINER, {
      method: "POST",
      url: `/api/v1/campaigns/${workbench.campaignId}/features`,
      payload: { name: "Neue Regel", featureType: "PASSIVE" },
    });
    expect(own.statusCode).toBe(201);

    const listed = await officialRulesets(ADMIN);
    expect(listed.json<{ data: OfficialRuleset[] }>().data).toEqual([
      expect.objectContaining({ code: "OFFICIAL_2024", workbench: expect.objectContaining({ campaignId: workbench.campaignId }) }),
    ]);
  });

  it("is one per ruleset", async () => {
    expect((await setUp()).statusCode).toBe(201);

    const again = await setUp(MAINTAINER);
    expect(again.statusCode).toBe(409);
    expect(again.json<{ error: { details: { reason: string } } }>().error.details.reason).toBe("workbenchExists");
  });

  it("stays out of the lists, limits and invitations, and closed to everybody else", async () => {
    const workbench = (await setUp()).json<{ campaignId: string }>();
    await runDurableHandlers(session.app, db);

    // Nobody's campaign list names it, also not the administrator's who set it up.
    const listed = await session.injectAs(ADMIN, { method: "GET", url: "/api/v1/campaigns" });
    expect(listed.json<{ data: { id: string }[] }>().data.map((campaign) => campaign.id)).not.toContain(workbench.campaignId);

    // Owned by an account without limits: never read-only because of a plan.
    const read = await session.injectAs(ADMIN, { method: "GET", url: `/api/v1/campaigns/${workbench.campaignId}` });
    expect(read.json<{ kind: string; readOnly: string | null }>()).toMatchObject({ kind: "WORKBENCH", readOnly: null });

    const invitation = await session.injectAs(ADMIN, {
      method: "POST",
      url: `/api/v1/campaigns/${workbench.campaignId}/invitations`,
      payload: { email: "player@example.test", role: "PLAYER" },
    });
    expect(invitation.statusCode).toBe(409);
    expect(invitation.json<{ error: { details: { reason: string } } }>().error.details.reason).toBe("workbench");

    expect((await session.injectAs(GM, { method: "GET", url: `/api/v1/campaigns/${workbench.campaignId}` })).statusCode).toBe(404);
    expect((await officialRulesets(GM)).statusCode).toBe(403);
    expect((await setUp(GM)).statusCode).toBe(403);
  });

  describe("official versions", () => {
    const changes = async () => {
      const response = await session.injectAs(ADMIN, { method: "GET", url: `/api/v1/official/rulesets/${ID.ruleset}/changes` });
      expect(response.statusCode).toBe(200);
      return response.json<Changes>();
    };

    const release = async (label: string, note: string | null = null) => {
      const response = await session.injectAs(ADMIN, {
        method: "POST",
        url: `/api/v1/official/rulesets/${ID.ruleset}/releases`,
        payload: { label, note },
      });
      expect({ status: response.statusCode, body: response.statusCode === 201 ? null : response.json() }).toEqual({ status: 201, body: null });
      await runDurableHandlers(session.app, db);
      return response.json<{ id: string; label: string; releasedByName: string | null; status: string }>();
    };

    const features = async (campaignId: string) => {
      const response = await session.injectAs(ADMIN, { method: "GET", url: `/api/v1/campaigns/${campaignId}/catalog/features` });
      expect(response.statusCode).toBe(200);
      return response.json<{ data: Feature[] }>().data;
    };

    /** Free plans hold one active campaign: each campaign of this test has its own owner. */
    const newCampaign = async (name: string, owner: TestActor = GM) => {
      const response = await session.injectAs(owner, { method: "POST", url: "/api/v1/campaigns", payload: { name, rulesetId: ID.ruleset } });
      expect(response.statusCode).toBe(201);
      await runDurableHandlers(session.app, db);
      return response.json<{ id: string }>().id;
    };

    it("share their pictures: campaigns refer to one copy that counts towards nobody's space", async () => {
      const workbench = (await setUp()).json<{ campaignId: string }>().campaignId;
      const monster = await session.injectAs(ADMIN, {
        method: "POST",
        url: `/api/v1/campaigns/${workbench}/monsters`,
        payload: { name: "Goblin", challengeRating: "1/4", statBlock: { size: "SMALL", creatureType: "HUMANOID" } },
      });
      expect(monster.statusCode).toBe(201);
      const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3, 4]);
      const uploaded = await sendMediaUpload((request) => session.injectAs(ADMIN, request), `/api/v1/campaigns/${workbench}/media`, {
        originalName: "goblin.png",
        mimeType: "image/png",
        content: png,
      });
      expect(uploaded.statusCode).toBe(201);
      const attached = await session.injectAs(ADMIN, {
        method: "POST",
        url: `/api/v1/campaigns/${workbench}/assets/${monster.json<{ assetId: string }>().assetId}/media`,
        payload: { mediaId: uploaded.json<{ id: string }>().id, role: "COVER", isPrimary: true, altText: "Ein Goblin", visibility: "WITH_ASSET" },
      });
      expect(attached.statusCode).toBe(201);

      await release("1");
      await release("2");
      const shared = await db.select().from(mediaFiles).where(eq(mediaFiles.scope, "SYSTEM"));
      expect(shared).toEqual([expect.objectContaining({ campaignId: null, status: "READY", originalName: "goblin.png" })]);

      const campaign = await newCampaign("Test Bilder");
      const [copy] = (await session.injectAs(GM, { method: "GET", url: `/api/v1/campaigns/${campaign}/monsters` })).json<{
        data: { assetId: string }[];
      }>().data;
      const covers = await session.injectAs(GM, {
        method: "POST",
        url: `/api/v1/campaigns/${campaign}/assets/covers`,
        payload: { assetIds: [copy!.assetId] },
      });
      expect(JSON.stringify(covers.json())).toContain(shared[0]!.id);

      const library = await session.injectAs(GM, { method: "GET", url: `/api/v1/campaigns/${campaign}/media` });
      expect(library.json()).toMatchObject({ storageUsage: { usedBytes: 0 } });
      expect(await db.select().from(mediaFiles).where(eq(mediaFiles.campaignId, campaign))).toEqual([]);

      // An export takes the picture along, so another app can import it.
      const preview = await session.injectAs(GM, { method: "GET", url: `/api/v1/campaigns/${campaign}/exports/preview` });
      expect(preview.json()).toMatchObject({ mediaFiles: 1 });
    });

    it("are released from the workbench and reach campaigns that took over the content before it existed", async () => {
      const global = await globalContent(session.app).create(ADMIN, "FEATURE", {
        name: "Zähigkeit",
        code: "toughness",
        summary: "Alt",
        featureType: "PASSIVE",
        rulesetPolicy: "RESTRICTED",
        rulesetIds: [ID.ruleset],
      });
      expect(global.statusCode).toBe(201);

      // A version of the global content, and a campaign holding it, from before the workbench.
      expect(await release("2026.1")).toMatchObject({ status: "READY", releasedByName: "User" });
      const older = await newCampaign("Test Alt");

      const workbench = (await setUp()).json<{ campaignId: string }>();
      await runDurableHandlers(session.app, db);

      // Taken over as it was: nothing to release.
      expect(await changes()).toEqual({ since: expect.objectContaining({ label: "2026.1" }), entries: [], unchanged: 1 });

      const [copy] = await features(workbench.campaignId);
      const changed = await session.injectAs(ADMIN, {
        method: "PATCH",
        url: `/api/v1/campaigns/${workbench.campaignId}/features/${copy!.id}`,
        payload: { expectedVersion: copy!.version, expectedAssetVersion: copy!.assetVersion, summary: "Neu" },
      });
      expect(changed.statusCode).toBe(200);
      const monster = await session.injectAs(ADMIN, {
        method: "POST",
        url: `/api/v1/campaigns/${workbench.campaignId}/monsters`,
        payload: { name: "Goblin", challengeRating: "1/4", statBlock: { size: "SMALL", creatureType: "HUMANOID" } },
      });
      expect(monster.statusCode).toBe(201);
      const draft = await session.injectAs(ADMIN, {
        method: "POST",
        url: `/api/v1/campaigns/${workbench.campaignId}/features`,
        payload: { name: "Noch nicht fertig", featureType: "PASSIVE", status: "DRAFT" },
      });
      expect(draft.statusCode).toBe(201);

      expect(await changes()).toMatchObject({
        entries: [
          { file: "features", name: "Zähigkeit", change: "CHANGED", fields: ["summary"] },
          { file: "monsters", name: "Goblin", change: "NEW" },
        ],
        unchanged: 0,
      });

      const second = await release("2026.2", "Errata");
      const file = await session.injectAs(ADMIN, { method: "GET", url: `/api/v1/official/releases/${second.id}/file` });
      expect(file.statusCode).toBe(200);
      expect(file.headers["content-type"]).toBe("application/zip");
      expect(await changes()).toMatchObject({ since: { label: "2026.2" }, entries: [] });

      // The older campaign recognises its copy and gets the monster.
      const updates = await session.injectAs(GM, { method: "GET", url: `/api/v1/campaigns/${older}/content-updates` });
      const [install] = updates.json<{ data: { id: string; available: { label: string } | null }[] }>().data;
      expect(install?.available).toMatchObject({ label: "2026.2" });
      const started = await session.injectAs(GM, { method: "POST", url: `/api/v1/campaigns/${older}/content-updates/${install!.id}` });
      expect(started.statusCode).toBe(202);
      await runDurableHandlers(session.app, db);
      const [check] = await db.select().from(campaignImports).where(eq(campaignImports.id, started.json<{ id: string }>().id));
      const entries = (check?.preview as { entries: PreviewEntry[] }).entries;
      expect(entries.find((entry) => entry.name === "Zähigkeit")).toMatchObject({
        status: "DUPLICATE",
        suggested: "OVERWRITE",
        update: { change: "CHANGED", sourceFields: ["summary"] },
      });
      expect(entries.find((entry) => entry.name === "Goblin")).toMatchObject({ status: "NEW", suggested: "CREATE" });
      expect(entries.find((entry) => entry.name === "Noch nicht fertig")).toBeUndefined();

      // A new campaign takes the newest version with the monster.
      const fresh = await newCampaign("Test Neu", ADMIN);
      expect((await features(fresh)).map((feature) => feature.summary)).toEqual(["Neu"]);
      const monsters = await session.injectAs(ADMIN, { method: "GET", url: `/api/v1/campaigns/${fresh}/monsters` });
      expect(monsters.json<{ data: { name: string }[] }>().data.map((entry) => entry.name)).toEqual(["Goblin"]);
    });

    async function campaignWithout(name: string): Promise<string> {
      const created = await session.injectAs(GM, {
        method: "POST",
        url: "/api/v1/campaigns",
        payload: { name, rulesetId: ID.ruleset, officialContent: false },
      });
      expect(created.statusCode).toBe(201);
      return created.json<{ id: string }>().id;
    }

    /** Takes official content over and answers the names the check offered. */
    async function takeOver(campaign: string, kind?: string): Promise<string[]> {
      const started = await session.injectAs(GM, {
        method: "POST",
        url: `/api/v1/campaigns/${campaign}/official-content`,
        ...(kind ? { payload: { kind } } : {}),
      });
      expect(started.statusCode).toBe(202);
      const importId = started.json<{ id: string }>().id;
      await runDurableHandlers(session.app, db);
      const confirmed = await session.injectAs(GM, {
        method: "POST",
        url: `/api/v1/campaigns/${campaign}/imports/${importId}/confirm`,
        payload: { strategy: "SKIP", actions: {} },
      });
      expect(confirmed.statusCode).toBe(202);
      await runDurableHandlers(session.app, db);
      const [row] = await db.select().from(campaignImports).where(eq(campaignImports.id, importId));
      expect(row?.status).toBe("DONE");
      return (row?.preview as { entries: PreviewEntry[] }).entries.map((entry) => entry.name);
    }

    it("are taken over later by a campaign created without them, released to its players", async () => {
      const workbench = (await setUp()).json<{ campaignId: string }>();
      await runDurableHandlers(session.app, db);
      const monster = await session.injectAs(ADMIN, {
        method: "POST",
        url: `/api/v1/campaigns/${workbench.campaignId}/monsters`,
        payload: { name: "Goblin", challengeRating: "1/4", statBlock: { size: "SMALL", creatureType: "HUMANOID" } },
      });
      expect(monster.statusCode).toBe(201);
      await session.injectAs(ADMIN, {
        method: "POST",
        url: `/api/v1/campaigns/${workbench.campaignId}/features`,
        payload: { name: "Zähigkeit", featureType: "PASSIVE", status: "ACTIVE" },
      });

      const campaign = await campaignWithout("Test Ohne");
      await release("2026.1");
      await takeOver(campaign);

      const [features] = [(await session.injectAs(GM, { method: "GET", url: `/api/v1/campaigns/${campaign}/catalog/features` })).json<{
        data: { code: string; releasedToPlayers: boolean }[];
      }>().data];
      expect(features).toEqual([expect.objectContaining({ releasedToPlayers: true })]);
      const monsters = await session.injectAs(GM, { method: "GET", url: `/api/v1/campaigns/${campaign}/monsters` });
      expect(monsters.json<{ data: { name: string }[] }>().data.map((entry) => entry.name)).toEqual(["Goblin"]);

      const installs = await session.injectAs(GM, { method: "GET", url: `/api/v1/campaigns/${campaign}/content-updates` });
      expect(installs.json<{ data: { source: { kind: string }; installed: { label: string } | null }[] }>().data).toEqual([
        expect.objectContaining({ source: expect.objectContaining({ kind: "OFFICIAL" }), installed: expect.objectContaining({ label: "2026.1" }) }),
      ]);
    });

    it("can be taken over by kind before any version is released, and again for the rest", async () => {
      const workbench = (await setUp()).json<{ campaignId: string }>().campaignId;
      await runDurableHandlers(session.app, db);
      const campaign = await campaignWithout("Test Ohne Version");
      const none = await session.injectAs(GM, { method: "POST", url: `/api/v1/campaigns/${campaign}/official-content` });
      expect(none.statusCode).toBe(409);
      expect(none.json<{ error: { details: { reason: string } } }>().error.details.reason).toBe("noOfficialContent");

      const add = async (path: string, payload: Record<string, unknown>) => {
        const added = await session.injectAs(ADMIN, { method: "POST", url: `/api/v1/campaigns/${workbench}/${path}`, payload });
        expect(added.statusCode).toBe(201);
        return added.json<{ assetId: string }>();
      };
      const monster = await add("monsters", { name: "Goblin", challengeRating: "1/4", statBlock: { size: "SMALL", creatureType: "HUMANOID" } });
      await add("features", { name: "Zähigkeit", featureType: "PASSIVE", status: "ACTIVE" });
      const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3, 4]);
      const picture = await sendMediaUpload((request) => session.injectAs(ADMIN, request), `/api/v1/campaigns/${workbench}/media`, {
        originalName: "goblin.png",
        mimeType: "image/png",
        content: png,
      });
      const attached = await session.injectAs(ADMIN, {
        method: "POST",
        url: `/api/v1/campaigns/${workbench}/assets/${monster.assetId}/media`,
        payload: { mediaId: picture.json<{ id: string }>().id, role: "COVER", isPrimary: true, altText: "Ein Goblin", visibility: "WITH_ASSET" },
      });
      expect(attached.statusCode).toBe(201);

      expect(await takeOver(campaign, "monsters")).toEqual(["Goblin"]);
      const own = await db.select().from(mediaFiles).where(eq(mediaFiles.scope, "SYSTEM"));
      expect(own).toHaveLength(1);

      expect((await takeOver(campaign)).sort()).toEqual(["Goblin", "Zähigkeit"]);
      const monsters = await session.injectAs(GM, { method: "GET", url: `/api/v1/campaigns/${campaign}/monsters` });
      expect(monsters.json<{ data: unknown[] }>().data).toHaveLength(1);
      const installs = await session.injectAs(GM, { method: "GET", url: `/api/v1/campaigns/${campaign}/content-updates` });
      expect(installs.json<{ data: unknown[] }>().data).toHaveLength(1);
    });
  });

  it("publishes official marketplace packages from a workbench: no review, kept by every administrator, no limit", async () => {
    const workbench = (await setUp()).json<{ campaignId: string }>().campaignId;
    await runDurableHandlers(session.app, db);
    const monster = await session.injectAs(ADMIN, {
      method: "POST",
      url: `/api/v1/campaigns/${workbench}/monsters`,
      payload: { name: "Goblin", challengeRating: "1/4", statBlock: { size: "SMALL", creatureType: "HUMANOID" } },
    });
    const submit = (as: TestActor, payload: Record<string, unknown>) =>
      session.injectAs(as, {
        method: "POST",
        url: `/api/v1/campaigns/${workbench}/marketplace/packages`,
        payload: {
          kind: "CONTENT",
          rightsConfirmed: true,
          title: "Test Bestiarium",
          license: { code: "QUESTARIA", attribution: null },
          summary: "Offizielle Monster",
          language: "de",
          label: "1.0",
          assetIds: [monster.json<{ assetId: string }>().assetId],
          ...payload,
        },
      });

    const library = await submit(ADMIN, { visibility: "PRIVATE" });
    expect(library.statusCode).toBe(409);

    const first = await submit(ADMIN, {});
    expect(first.statusCode).toBe(202);
    const packageId = first.json<{ id: string }>().id;
    await runDurableHandlers(session.app, db);

    const browse = async (query: string) =>
      (await session.injectAs(GM, { method: "GET", url: `/api/v1/marketplace/packages${query}` })).json<{
        data: { id: string; official: boolean }[];
      }>().data;
    expect(await browse("?official=true")).toEqual([expect.objectContaining({ id: packageId, official: true })]);

    // Another administrator keeps it, from the workbench; nobody's limit counts it.
    const second = await submit(MAINTAINER, { packageId, label: "1.1" });
    expect(second.statusCode).toBe(202);
    await runDurableHandlers(session.app, db);
    const page = await session.injectAs(GM, { method: "GET", url: `/api/v1/marketplace/packages/${packageId}` });
    expect(page.json<{ version: { label: string }; versions: { label: string; publishedBy: string | null }[] }>()).toMatchObject({
      version: { label: "1.1" },
      versions: [{ label: "1.1", publishedBy: "User" }, { label: "1.0", publishedBy: "User" }],
    });
    const mine = await session.injectAs(MAINTAINER, { method: "GET", url: "/api/v1/me/marketplace/packages" });
    expect(mine.json<{ data: { id: string; fromWorkbench: boolean }[]; usage: { used: number } }>()).toMatchObject({
      data: [{ id: packageId, fromWorkbench: true }],
      usage: { used: 0 },
    });

    // `false` filters nothing.
    expect(await browse("?official=false")).toHaveLength(1);
  });

  it("lets administrators keep rulesets; deleting one takes its workbench along", async () => {
    const payload = {
      code: "TEST_ROUTES",
      name: "Test Routen",
      editionYear: 2024,
      licenseCode: "TEST",
      levelProgressions: Array.from({ length: 20 }, (_, index) => ({
        characterLevel: index + 1,
        proficiencyBonus: Math.floor(index / 4) + 2,
        experienceThreshold: index * 1000,
      })),
      spellSlotProgressions: [{ casterLevel: 1, slotLevel: 1, slotCount: 2 }],
    };
    expect((await session.injectAs(GM, { method: "POST", url: "/api/v1/official/rulesets", payload })).statusCode).toBe(403);

    const created = await session.injectAs(ADMIN, { method: "POST", url: "/api/v1/official/rulesets", payload });
    expect(created.statusCode).toBe(201);
    const ruleset = created.json<{ id: string; version: number }>();

    const renamed = await session.injectAs(MAINTAINER, {
      method: "PATCH",
      url: `/api/v1/official/rulesets/${ruleset.id}`,
      payload: { expectedVersion: ruleset.version, name: "Test Routen 2" },
    });
    expect(renamed.statusCode).toBe(200);
    expect(renamed.json()).toMatchObject({ name: "Test Routen 2", merged: [] });

    const workbench = await session.injectAs(ADMIN, { method: "POST", url: "/api/v1/official/workbenches", payload: { rulesetId: ruleset.id } });
    expect(workbench.statusCode).toBe(201);
    await runDurableHandlers(session.app, db);

    const deleted = await session.injectAs(ADMIN, { method: "DELETE", url: `/api/v1/official/rulesets/${ruleset.id}` });
    expect(deleted.statusCode).toBe(204);
    expect(await db.select().from(campaigns).where(eq(campaigns.id, workbench.json<{ campaignId: string }>().campaignId))).toEqual([]);

    // A ruleset a campaign uses stays.
    await session.injectAs(GM, { method: "POST", url: "/api/v1/campaigns", payload: { name: "Test", rulesetId: ID.ruleset } });
    const refused = await session.injectAs(ADMIN, { method: "DELETE", url: `/api/v1/official/rulesets/${ID.ruleset}` });
    expect(refused.statusCode).toBe(409);
    expect(refused.json()).toMatchObject({ error: { details: { reason: "rulesetInUse", campaigns: 1 } } });
  });
});
