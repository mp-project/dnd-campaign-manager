import { createDrizzleDb, createPgPool } from "#core/db/pool";
import { assets, campaignMemberships, campaigns, rulesets, users } from "#core/db/schema";
import { buildTestApp, type TestActor } from "#test/helpers/buildTestApp";

const TEST_DB_URL =
  process.env.TEST_DATABASE_URL ?? "postgres://postgres:postgres@127.0.0.1:5321/dnd_campaign_manager_test";

const ID = {
  ruleset: "10000000-0000-4000-8000-000000002024",
  gm: "a0000000-0000-4000-8000-000000000001",
  player: "a0000000-0000-4000-8000-000000000002",
  editor: "a0000000-0000-4000-8000-000000000004",
  foreignGm: "a0000000-0000-4000-8000-000000000005",
  campaign: "c0000000-0000-4000-8000-00000000000a",
  foreignCampaign: "c0000000-0000-4000-8000-00000000000b",
  elf: "d0000000-0000-4000-8000-000000000001",
  foreignElf: "d0000000-0000-4000-8000-000000000002",
} as const;

const actor = (actorId: string): TestActor => ({ actorId, systemRole: "USER" });

const GM = actor(ID.gm);
const EDITOR = actor(ID.editor);
const PLAYER = actor(ID.player);

type Ref = { assetId: string; name: string };

type NpcBody = {
  view: "FULL" | "PLAYER";
  id: string;
  assetId: string;
  version: number;
  assetVersion: number;
  name: string;
  status: string;
  role: string;
  roleLabel: string | null;
  attitude?: string;
  lifeStatus?: string;
  speciesAssetId?: string | null;
  speciesText: string | null;
  locationAssetId?: string | null;
  epithet: string | null;
  appearance: string | null;
  voice?: string | null;
  descriptionHtml: string;
  gmNotes?: string | null;
  secretHtml: string | null;
  species: Ref | null;
  location: Ref | null;
  relationships: { linkId: string; direction: string; kind: string; person: Ref }[];
  merged?: string[];
};

describe("npcs", () => {
  const pool = createPgPool(TEST_DB_URL);
  const db = createDrizzleDb(pool);
  let session: ReturnType<typeof buildTestApp>;

  const url = (campaignId: string = ID.campaign) => `/api/v1/campaigns/${campaignId}/npcs`;

  const create = (payload: Record<string, unknown>, as: TestActor = GM) =>
    session.injectAs(as, { method: "POST", url: url(), payload });

  const createOk = async (payload: Record<string, unknown>, as: TestActor = GM) => {
    const response = await create(payload, as);

    expect(response.statusCode).toBe(201);

    return response.json() as NpcBody;
  };

  const get = (id: string, as: TestActor = GM) => session.injectAs(as, { method: "GET", url: `${url()}/${id}` });

  const getOk = async (id: string, as: TestActor = GM) => {
    const response = await get(id, as);

    expect(response.statusCode).toBe(200);

    return response.json() as NpcBody;
  };

  const list = async (as: TestActor, query = "") => {
    const response = await session.injectAs(as, { method: "GET", url: `${url()}${query}` });

    expect(response.statusCode).toBe(200);

    return (response.json() as { data: NpcBody[] }).data;
  };

  const update = (npc: NpcBody, payload: Record<string, unknown>, as: TestActor = GM) =>
    session.injectAs(as, {
      method: "PATCH",
      url: `${url()}/${npc.id}`,
      payload: { expectedVersion: npc.version, expectedAssetVersion: npc.assetVersion, ...payload },
    });

  const place = async (name: string) => {
    const response = await session.injectAs(GM, {
      method: "POST",
      url: `/api/v1/campaigns/${ID.campaign}/locations`,
      payload: { name, type: "CITY" },
    });

    expect(response.statusCode).toBe(201);

    return response.json() as { id: string; assetId: string; assetVersion: number };
  };

  const share = async (assetId: string) => {
    const response = await session.injectAs(GM, {
      method: "POST",
      url: `/api/v1/campaigns/${ID.campaign}/shares`,
      payload: { assetId, audience: "ALL_PLAYERS" },
    });

    expect(response.statusCode).toBe(201);

    return response.json() as { id: string };
  };

  const relate = (source: NpcBody, target: NpcBody, kind: string) =>
    session.injectAs(GM, {
      method: "POST",
      url: `/api/v1/campaigns/${ID.campaign}/assets/${source.assetId}/links`,
      payload: { targetAssetId: target.assetId, relationType: "NPC_RELATIONSHIP", metadata: { kind } },
    });

  beforeAll(async () => {
    session = buildTestApp();
    await session.app.ready();
  });

  beforeEach(async () => {
    await db.insert(rulesets).values({
      id: ID.ruleset,
      code: "NPCS_MAIN",
      name: "Ruleset",
      status: "ACTIVE",
      editionYear: 2024,
      sourceReference: {},
      licenseCode: "TEST",
    });
    await db.insert(users).values(
      [ID.gm, ID.player, ID.editor, ID.foreignGm].map((id) => ({
        id,
        email: `${id}@example.test`,
        displayName: "User",
        systemRole: "USER" as const,
        status: "ACTIVE" as const,
        emailVerifiedAt: new Date(),
      })),
    );
    await db.insert(campaigns).values(
      [
        { id: ID.campaign, ownerUserId: ID.gm, slug: "own" },
        { id: ID.foreignCampaign, ownerUserId: ID.foreignGm, slug: "foreign" },
      ].map((campaign) => ({
        ...campaign,
        rulesetId: ID.ruleset,
        name: "Campaign",
        status: "ACTIVE" as const,
        createdBy: campaign.ownerUserId,
      })),
    );
    await db.insert(campaignMemberships).values([
      { campaignId: ID.campaign, userId: ID.gm, role: "EDITOR", createdBy: ID.gm },
      { campaignId: ID.campaign, userId: ID.editor, role: "EDITOR", createdBy: ID.gm },
      { campaignId: ID.campaign, userId: ID.player, role: "PLAYER", createdBy: ID.gm },
      { campaignId: ID.foreignCampaign, userId: ID.foreignGm, role: "EDITOR", createdBy: ID.foreignGm },
    ]);
    const species = { scope: "CAMPAIGN" as const, origin: "CUSTOM" as const, assetType: "SPECIES" as const, status: "ACTIVE" as const };
    await db.insert(assets).values([
      { ...species, id: ID.elf, campaignId: ID.campaign, title: "Waldelf", slug: "waldelf" },
      { ...species, id: ID.foreignElf, campaignId: ID.foreignCampaign, title: "Hochelf", slug: "hochelf" },
    ]);
  });

  afterAll(async () => {
    await session.app.close();
    await pool.end();
  });

  describe("writing", () => {
    it("creates a person with its asset and answers the full view", async () => {
      const harbour = await place("Grauhafen");
      const npc = await createOk({
        name: "Mira Kessel",
        role: "AUTHORITY",
        roleLabel: "Hafenmeisterin",
        attitude: "SUSPICIOUS",
        speciesAssetId: ID.elf,
        locationAssetId: harbour.assetId,
        epithet: "Die Frau mit dem Fernrohr",
        appearance: "Wettergegerbt",
        voice: "Rau, knapp",
        description: "Führt den **Hafen**.",
        gmNotes: "Schmuggelt selbst.",
      });

      expect(npc).toMatchObject({
        view: "FULL",
        status: "ACTIVE",
        role: "AUTHORITY",
        attitude: "SUSPICIOUS",
        lifeStatus: "ALIVE",
        species: { assetId: ID.elf, name: "Waldelf" },
        location: { assetId: harbour.assetId, name: "Grauhafen" },
        relationships: [],
      });
      expect(npc.descriptionHtml).toContain("<strong>Hafen</strong>");
      expect((await list(GM)).map((item) => [item.name, item.location?.name])).toEqual([["Mira Kessel", "Grauhafen"]]);
    });

    it("takes a species or a species text, never both, and naming one clears the other", async () => {
      expect((await create({ name: "Both", speciesAssetId: ID.elf, speciesText: "Halbork" })).statusCode).toBe(400);

      const npc = await createOk({ name: "Brann", speciesAssetId: ID.elf });
      const changed = await update(npc, { speciesText: "Halbork" });

      expect(changed.statusCode).toBe(200);
      expect(changed.json()).toMatchObject({ speciesAssetId: null, speciesText: "Halbork", species: null });
    });

    it("refuses a species that isn't one the campaign may use", async () => {
      const harbour = await place("Grauhafen");

      expect((await create({ name: "Foreign", speciesAssetId: ID.foreignElf })).statusCode).toBe(404);

      const wrongType = await create({ name: "Wrong", speciesAssetId: harbour.assetId });

      expect(wrongType.statusCode).toBe(409);
      expect(await list(GM)).toEqual([]);
    });

    it("needs an active place of the campaign to stay at, but keeps naming one archived later", async () => {
      const harbour = await place("Grauhafen");
      const unknown = await create({ name: "Lost", locationAssetId: ID.elf });

      expect(unknown.statusCode).toBe(409);
      expect(unknown.json().error.details.issues[0]).toMatchObject({ path: ["locationAssetId"], code: "LOCATION_MISSING" });

      const npc = await createOk({ name: "Mira", locationAssetId: harbour.assetId });
      const archived = await session.injectAs(GM, {
        method: "DELETE",
        url: `/api/v1/campaigns/${ID.campaign}/locations/${harbour.id}?expectedAssetVersion=${harbour.assetVersion}`,
      });

      expect(archived.statusCode).toBe(200);
      expect((await getOk(npc.id)).location).toEqual({ assetId: harbour.assetId, name: "Grauhafen" });
      expect((await list(GM, `?locationAssetId=${harbour.assetId}`)).map((item) => item.name)).toEqual(["Mira"]);

      const moved = await create({ name: "Brann", locationAssetId: harbour.assetId });

      expect(moved.json().error.details.issues[0]).toMatchObject({ code: "LOCATION_ARCHIVED" });
      // Other changes of the person still go through.
      expect((await update(npc, { attitude: "FRIENDLY" })).statusCode).toBe(200);
    });

    it("keeps a newer value of somebody else as a conflict and lets only GMs and editors write", async () => {
      const npc = await createOk({ name: "Mira" });

      expect((await update(npc, { attitude: "HOSTILE" }, EDITOR)).statusCode).toBe(200);
      expect((await update(npc, { attitude: "ALLIED" })).statusCode).toBe(412);
      expect((await update(npc, { voice: "Leise" })).statusCode).toBe(200);
      expect((await create({ name: "Player made" }, PLAYER)).statusCode).toBe(403);
    });

    it("archives and restores a person", async () => {
      const npc = await createOk({ name: "Mira" });
      const archived = await session.injectAs(GM, {
        method: "DELETE",
        url: `${url()}/${npc.id}?expectedAssetVersion=${npc.assetVersion}`,
      });

      expect(archived.json()).toMatchObject({ status: "ARCHIVED" });
      expect(await list(GM)).toEqual([]);
      expect((await list(GM, "?archived=true")).map((item) => item.name)).toEqual(["Mira"]);
      expect((await update(archived.json() as NpcBody, { voice: "Leise" })).statusCode).toBe(409);

      const restored = await session.injectAs(GM, {
        method: "POST",
        url: `${url()}/${npc.id}/restore`,
        payload: { expectedAssetVersion: (archived.json() as NpcBody).assetVersion },
      });

      expect(restored.json()).toMatchObject({ status: "ACTIVE" });
    });
  });

  describe("stat block", () => {
    type StatBlockBody = { version: number; abilities: Record<string, { score: number }>; derived: { proficiencyBonus: number; hitPoints: number | null } };
    const abilities = (scores: Record<string, number>) =>
      Object.fromEntries(["str", "dex", "con", "int", "wis", "cha"].map((ability) => [ability, { score: scores[ability] ?? 10 }]));
    const full = (body: unknown) => body as NpcBody & { level: number | null; statBlock: StatBlockBody | null };

    it("comes with the person when given, with the proficiency bonus of its level", async () => {
      const plain = await createOk({ name: "Mira" });
      const fighter = full(
        await createOk({ name: "Hauptmann Brann", level: 5, statBlock: { abilities: abilities({ str: 16 }), combat: { hitPointFormula: "5d10 + 10" } } }),
      );

      expect(full(plain)).toMatchObject({ level: null, statBlock: null });
      expect(fighter.level).toBe(5);
      expect(fighter.statBlock).toMatchObject({ abilities: { str: { score: 16 } }, derived: { proficiencyBonus: 3, hitPoints: 37 } });
      expect(full(await getOk(fighter.id, GM)).statBlock?.version).toBe(fighter.statBlock?.version);
      expect((await list(GM)).map((item) => [item.name, (item as { hasStatBlock?: boolean }).hasStatBlock])).toEqual([
        ["Hauptmann Brann", true],
        ["Mira", false],
      ]);
    });

    it("is added, changed and removed with the person, each against the version the client edited", async () => {
      const npc = await createOk({ name: "Mira" });
      const added = await update(npc, { level: 9, statBlock: { expectedVersion: null, size: "SMALL" } });

      expect(added.statusCode).toBe(200);
      const withBlock = full(added.json());
      expect(withBlock.statBlock).toMatchObject({ size: "SMALL", derived: { proficiencyBonus: 4 } });
      // Adding again (somebody else was first) is a conflict.
      expect((await update(withBlock, { statBlock: { expectedVersion: null } })).statusCode).toBe(412);

      const changed = await update(withBlock, {
        statBlock: { expectedVersion: withBlock.statBlock?.version, abilities: { ...withBlock.statBlock?.abilities, dex: { score: 18, savingThrowProficient: true, savingThrowOverride: null } } },
      });

      expect(changed.statusCode).toBe(200);
      const after = full(changed.json());
      expect(after.statBlock?.abilities.dex?.score).toBe(18);
      // A stale stat block version is a conflict.
      expect((await update(after, { statBlock: { expectedVersion: withBlock.statBlock?.version, size: "LARGE" } })).statusCode).toBe(412);

      const removed = await update(after, { statBlock: null });

      expect(removed.statusCode).toBe(200);
      expect(full(removed.json()).statBlock).toBeNull();
      expect((await list(GM)).map((item) => (item as { hasStatBlock?: boolean }).hasStatBlock)).toEqual([false]);
      // Changing the removed one is a conflict; adding a new one works.
      const gone = full(removed.json());
      expect((await update(gone, { statBlock: { expectedVersion: after.statBlock?.version, size: "LARGE" } })).statusCode).toBe(412);
      expect((await update(gone, { statBlock: { expectedVersion: null } })).statusCode).toBe(200);
    });

    it("refuses an invalid stat block or level and stays hidden from players", async () => {
      const npc = await createOk({ name: "Mira", level: 2, statBlock: {} });

      expect((await update(npc, { level: 21 })).statusCode).toBe(400);
      expect((await update(npc, { statBlock: { expectedVersion: null, abilities: abilities({ str: 31 }) } })).statusCode).toBe(400);

      await share(npc.assetId);
      const seen = await getOk(npc.id, PLAYER);

      expect(seen).not.toHaveProperty("statBlock");
      expect(seen).not.toHaveProperty("level");
      expect(await list(PLAYER)).toEqual([expect.not.objectContaining({ hasStatBlock: expect.anything() })]);
    });
  });

  describe("players", () => {
    it("read a person only once it is shared, in the player view", async () => {
      const harbour = await place("Grauhafen");
      const npc = await createOk({
        name: "Mira",
        attitude: "HOSTILE",
        voice: "Rau",
        gmNotes: "Schmuggelt",
        secret: "Ist die Tochter des Fürsten.",
        speciesAssetId: ID.elf,
        locationAssetId: harbour.assetId,
        appearance: "Wettergegerbt",
      });

      expect((await get(npc.id, PLAYER)).statusCode).toBe(404);
      expect(await list(PLAYER)).toEqual([]);

      await share(npc.assetId);

      const seen = await getOk(npc.id, PLAYER);

      expect(seen).toMatchObject({ view: "PLAYER", name: "Mira", appearance: "Wettergegerbt", secretHtml: null });
      expect(seen).not.toHaveProperty("attitude");
      expect(seen).not.toHaveProperty("voice");
      expect(seen).not.toHaveProperty("gmNotes");
      // The species isn't released and the place isn't shared.
      expect(seen.species).toBeNull();
      expect(seen.location).toBeNull();
      // Nor does filtering by the place tell who stays there.
      expect(await list(PLAYER, `?locationAssetId=${harbour.assetId}`)).toEqual([]);

      await share(harbour.assetId);
      await update(npc, { secretRevealed: true });

      const later = await getOk(npc.id, PLAYER);

      expect(later.location).toEqual({ assetId: harbour.assetId, name: "Grauhafen" });
      expect(later.secretHtml).toContain("Tochter des Fürsten");
      expect((await list(PLAYER)).map((item) => [item.view, item.name, item.location?.name])).toEqual([
        ["PLAYER", "Mira", "Grauhafen"],
      ]);
      expect((await list(PLAYER, `?locationAssetId=${harbour.assetId}`)).map((item) => item.name)).toEqual(["Mira"]);
    });

    it("get the player view as the content of a share", async () => {
      const npc = await createOk({ name: "Mira", gmNotes: "Schmuggelt" });
      const { id } = await share(npc.assetId);
      const content = await session.injectAs(PLAYER, {
        method: "GET",
        url: `/api/v1/campaigns/${ID.campaign}/shares/${id}/content`,
      });

      expect(content.statusCode).toBe(200);
      expect(JSON.stringify(content.json())).not.toContain("Schmuggelt");
    });
  });

  describe("relationships", () => {
    it("shows them in both directions and to players only between persons they read", async () => {
      const mira = await createOk({ name: "Mira" });
      const brann = await createOk({ name: "Brann" });

      expect((await relate(mira, brann, "NOT_A_KIND")).statusCode).toBe(400);
      expect((await relate(mira, brann, "RIVAL")).statusCode).toBe(201);

      expect((await getOk(mira.id)).relationships).toEqual([
        expect.objectContaining({ direction: "OUT", kind: "RIVAL", person: { assetId: brann.assetId, name: "Brann" } }),
      ]);
      expect((await getOk(brann.id)).relationships).toEqual([
        expect.objectContaining({ direction: "IN", kind: "RIVAL", person: { assetId: mira.assetId, name: "Mira" } }),
      ]);

      await share(mira.assetId);
      expect((await getOk(mira.id, PLAYER)).relationships).toEqual([]);

      await share(brann.assetId);
      expect((await getOk(mira.id, PLAYER)).relationships.map((item) => item.person.name)).toEqual(["Brann"]);
    });

    it("links persons only", async () => {
      const mira = await createOk({ name: "Mira" });
      const harbour = await place("Grauhafen");
      const response = await session.injectAs(GM, {
        method: "POST",
        url: `/api/v1/campaigns/${ID.campaign}/assets/${mira.assetId}/links`,
        payload: { targetAssetId: harbour.assetId, relationType: "NPC_RELATIONSHIP", metadata: { kind: "FRIEND" } },
      });

      expect(response.statusCode).toBe(400);
    });
  });

  describe("usages", () => {
    it("reports the species a person uses", async () => {
      await createOk({ name: "Mira", speciesAssetId: ID.elf });
      const usages = await session.injectAs(GM, {
        method: "GET",
        url: `/api/v1/campaigns/${ID.campaign}/assets/${ID.elf}/usages`,
      });

      expect(usages.statusCode).toBe(200);
      expect(JSON.stringify(usages.json())).toContain("NPC_SPECIES");
    });
  });
});
