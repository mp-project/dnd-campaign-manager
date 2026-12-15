import { createDrizzleDb, createPgPool } from "#core/db/pool";
import { campaignMemberships, campaigns, rulesets, users } from "#core/db/schema";
import { buildTestApp, type TestActor } from "#test/helpers/buildTestApp";

const TEST_DB_URL =
  process.env.TEST_DATABASE_URL ?? "postgres://postgres:postgres@127.0.0.1:5321/dnd_campaign_manager_test";

const ID = {
  ruleset: "10000000-0000-4000-8000-000000002024",
  gm: "a0000000-0000-4000-8000-000000000001",
  player: "a0000000-0000-4000-8000-000000000002",
  editor: "a0000000-0000-4000-8000-000000000004",
  campaign: "c0000000-0000-4000-8000-00000000000a",
} as const;

const actor = (actorId: string): TestActor => ({ actorId, systemRole: "USER" });

const GM = actor(ID.gm);
const EDITOR = actor(ID.editor);
const PLAYER = actor(ID.player);

type Ref = { assetId: string; assetType: string; name: string };

type EncounterBody = {
  view: "FULL" | "PLAYER";
  id: string;
  assetId: string;
  version: number;
  assetVersion: number;
  name: string;
  state: string;
  outcome: string | null;
  locationAssetId: string | null;
  monsters?: { monsterAssetId: string; count: number }[];
  npcAssetIds?: string[];
  difficulty?: {
    method: string;
    party: { size: number; level: number; source: string };
    monsterCount: number;
    experience: number;
    thresholds: Record<string, number | null>;
    rating: string | null;
    difficulty: string | null;
  };
  rewardExperience?: number | null;
  references: Ref[];
  reputation?: { booked: number; withdrawn: number; missing: Ref[] } | null;
};

type Created = { id: string; assetId: string; assetVersion: number; version: number };

describe("encounters", () => {
  const pool = createPgPool(TEST_DB_URL);
  const db = createDrizzleDb(pool);
  let session: ReturnType<typeof buildTestApp>;

  const base = `/api/v1/campaigns/${ID.campaign}`;
  const url = `${base}/encounters`;

  const request = (as: TestActor, method: "GET" | "POST" | "PATCH" | "DELETE", path: string, payload?: Record<string, unknown>) =>
    session.injectAs(as, { method, url: path, ...(payload ? { payload } : {}) });

  const expectStatus = (response: { statusCode: number; json: () => unknown }, status: number) =>
    expect({ status: response.statusCode, body: response.statusCode === status ? null : response.json() }).toEqual({ status, body: null });

  const createIn = async (path: string, payload: Record<string, unknown>): Promise<Created> => {
    const response = await request(GM, "POST", `${base}/${path}`, payload);

    expectStatus(response, 201);

    return response.json() as Created;
  };

  const createOk = async (payload: Record<string, unknown>, as: TestActor = GM) => {
    const response = await request(as, "POST", url, payload);

    expectStatus(response, 201);

    return response.json() as EncounterBody;
  };

  const getOk = async (id: string, as: TestActor = GM) => {
    const response = await request(as, "GET", `${url}/${id}`);

    expect(response.statusCode).toBe(200);

    return response.json() as EncounterBody;
  };

  const setState = (encounter: EncounterBody, state: string, outcome?: string, as: TestActor = GM) =>
    request(as, "POST", `${url}/${encounter.id}/state`, {
      state,
      ...(outcome ? { outcome } : {}),
      expectedVersion: encounter.version,
    });

  const setStateOk = async (encounter: EncounterBody, state: string, outcome?: string) => {
    const response = await setState(encounter, state, outcome);

    expectStatus(response, 200);

    return response.json() as EncounterBody;
  };

  const writeSettings = async (section: string, payload: Record<string, unknown>) => {
    const settings = (await request(GM, "GET", `${base}/settings`)).json() as { version: number };
    const response = await request(GM, "PATCH", `${base}/settings/${section}`, { ...payload, expectedVersion: settings.version });

    expect(response.statusCode).toBe(200);
  };

  const openAccount = async (subjectAssetId: string) => {
    const response = await request(GM, "POST", `${base}/reputation/accounts`, { subjectAssetId });

    expect(response.statusCode).toBe(201);

    return response.json() as { id: string };
  };

  const accountOf = async (accountId: string) =>
    (await request(GM, "GET", `${base}/reputation/accounts/${accountId}`)).json() as {
      points: number;
      entries: { source: string; delta: number; sourceKey: string | null; sourceAsset: { name: string } | null }[];
    };

  const share = async (assetId: string) => {
    const response = await request(GM, "POST", `${base}/shares`, { assetId, audience: "ALL_PLAYERS" });

    expect(response.statusCode).toBe(201);
  };

  beforeAll(async () => {
    session = buildTestApp();
    await session.app.ready();
  });

  beforeEach(async () => {
    await db.insert(rulesets).values({
      id: ID.ruleset,
      code: "ENCOUNTERS_MAIN",
      name: "Ruleset",
      status: "ACTIVE",
      editionYear: 2024,
      sourceReference: {},
      licenseCode: "TEST",
    });
    await db.insert(users).values(
      [ID.gm, ID.player, ID.editor].map((id) => ({
        id,
        email: `${id}@example.test`,
        displayName: "User",
        systemRole: "USER" as const,
        status: "ACTIVE" as const,
        emailVerifiedAt: new Date(),
      })),
    );
    await db.insert(campaigns).values({
      id: ID.campaign,
      ownerUserId: ID.gm,
      slug: "own",
      rulesetId: ID.ruleset,
      name: "Campaign",
      status: "ACTIVE",
      createdBy: ID.gm,
    });
    await db.insert(campaignMemberships).values([
      { campaignId: ID.campaign, userId: ID.gm, role: "EDITOR", createdBy: ID.gm },
      { campaignId: ID.campaign, userId: ID.editor, role: "EDITOR", createdBy: ID.gm },
      { campaignId: ID.campaign, userId: ID.player, role: "PLAYER", createdBy: ID.gm },
    ]);
  });

  afterAll(async () => {
    await session.app.close();
    await pool.end();
  });

  it("creates an encounter with its place, persons, monsters and reward, and keeps monsters and items in use", async () => {
    const gate = await createIn("locations", { name: "Nordtor", type: "SITE" });
    const rovan = await createIn("npcs", { name: "Rovan" });
    const goblin = await createIn("monsters", { name: "Goblin", challengeRating: "1/4" });
    const wolf = await createIn("monsters", { name: "Aschenwolf", challengeRating: "1" });
    const pouch = await createIn("items", { name: "Reisebeutel", category: "ADVENTURING_GEAR" });

    const encounter = await createOk(
      {
        name: "Überfall am Nordtor",
        type: "COMBAT",
        locationAssetId: gate.assetId,
        opposingAlignment: "EVIL",
        triggerTiming: "ON_ENTER_LOCATION",
        triggerText: "In der Dämmerung",
        description: "Banditen greifen den **Konvoi** an.",
        gmNotes: "Rovan erkennt das Siegel.",
        phases: [{ key: "arrival", name: "Ankunft", text: "Der Konvoi erreicht das Tor." }],
        challenges: [{ key: "calm", name: "Zugtiere beruhigen", ability: null, skill: "animal-handling", dc: 12, note: null }],
        monsters: [
          { monsterAssetId: goblin.assetId, count: 4 },
          { monsterAssetId: wolf.assetId, count: 1 },
        ],
        npcs: [{ npcAssetId: rovan.assetId, side: "ALLY" }],
        rewards: { coins: [{ currency: "GP", amount: "2d6 x 10" }], items: [{ itemAssetId: pouch.assetId }] },
      },
      EDITOR,
    );

    expect(encounter).toMatchObject({ view: "FULL", state: "PLANNED", outcome: null, rewardExperience: 400 });
    // 2024: four characters of level 1 (the campaign's group) have the budgets 200, 300 and 400.
    expect(encounter.difficulty).toEqual({
      method: "DMG_2024",
      party: { size: 4, level: 1, source: "CAMPAIGN" },
      monsterCount: 5,
      experience: 400,
      adjustedExperience: 400,
      multiplier: null,
      thresholds: { EASY: 200, MEDIUM: 300, HARD: 400, DEADLY: null },
      rating: "HARD",
      difficulty: "HARD",
    });
    expect(encounter.references.map((ref) => ref.name).sort()).toEqual(
      ["Aschenwolf", "Goblin", "Nordtor", "Reisebeutel", "Rovan"].sort(),
    );

    // Monsters and reward items are in use; place and person stay archivable.
    for (const [path, created] of [["monsters", wolf], ["items", pouch]] as const) {
      const archived = await request(GM, "DELETE", `${base}/${path}/${created.id}?expectedAssetVersion=${created.assetVersion}`);
      expect(archived.statusCode).toBe(409);
    }
    expect((await request(GM, "DELETE", `${base}/npcs/${rovan.id}?expectedAssetVersion=${rovan.assetVersion}`)).statusCode).toBe(200);
    expect((await getOk(encounter.id)).references.map((ref) => ref.name)).toContain("Rovan");

    const listed = (await request(GM, "GET", url)).json() as { data: EncounterBody[] };
    expect(listed.data).toHaveLength(1);
    expect(listed.data[0]).toMatchObject({ difficulty: { rating: "HARD" }, rewardExperience: 400 });
    expect((await request(GM, "GET", `${url}?involvedAssetId=${goblin.assetId}`)).json().data).toHaveLength(1);
    expect((await request(GM, "GET", `${url}?involvedAssetId=${pouch.assetId}`)).json().data).toHaveLength(0);
  });

  it("computes the difficulty for the encounter's own group, the campaign's group and an override", async () => {
    const wolf = await createIn("monsters", { name: "Aschenwolf", challengeRating: "1" });
    let encounter = await createOk({ name: "Wölfe", monsters: [{ monsterAssetId: wolf.assetId, count: 2 }] });

    expect(encounter.difficulty).toMatchObject({ rating: "HARD", party: { source: "CAMPAIGN" } });

    await writeSettings("party", { size: 4, level: 3 });
    encounter = await getOk(encounter.id);
    // Level 3: 600, 900, 1600 for four characters.
    expect(encounter.difficulty).toMatchObject({ rating: "EASY", party: { size: 4, level: 3, source: "CAMPAIGN" } });

    const own = await request(GM, "PATCH", `${url}/${encounter.id}`, {
      partySize: 2,
      partyLevel: 1,
      difficultyOverride: "MEDIUM",
      expectedVersion: encounter.version,
      expectedAssetVersion: encounter.assetVersion,
    });
    expectStatus(own, 200);
    encounter = own.json() as EncounterBody;
    expect(encounter.difficulty).toMatchObject({
      party: { size: 2, level: 1, source: "ENCOUNTER" },
      rating: "DEADLY",
      difficulty: "MEDIUM",
    });

    // The group is named whole.
    const half = await request(GM, "PATCH", `${url}/${encounter.id}`, {
      partySize: 3,
      expectedVersion: encounter.version,
      expectedAssetVersion: encounter.assetVersion,
    });
    expect(half.statusCode).toBe(400);
    expect((await request(GM, "POST", url, { name: "X", partySize: 3, partyLevel: null })).statusCode).toBe(400);

    // Without monsters there is nothing to rate; the reward's own experience counts.
    const talk = await createOk({ name: "Verhandlung", type: "SOCIAL", rewards: { experienceFromMonsters: false, experience: 150 } });
    expect(talk).toMatchObject({ difficulty: { rating: null, difficulty: null, monsterCount: 0 }, rewardExperience: 150 });
  });

  it("refuses content of the wrong kind, of nowhere or archived at its field", async () => {
    const gate = await createIn("locations", { name: "Nordtor", type: "SITE" });
    const goblin = await createIn("monsters", { name: "Goblin" });

    const wrongKind = await request(GM, "POST", url, { name: "E", monsters: [{ monsterAssetId: gate.assetId, count: 1 }] });
    expect(wrongKind.statusCode).toBe(409);
    expect(wrongKind.json()).toMatchObject({
      error: { details: { issues: [{ path: ["monsters", 0, "monsterAssetId"], code: "REFERENCE_MISSING" }] } },
    });

    expect((await request(GM, "DELETE", `${base}/monsters/${goblin.id}?expectedAssetVersion=${goblin.assetVersion}`)).statusCode).toBe(200);
    const archived = await request(GM, "POST", url, { name: "E", monsters: [{ monsterAssetId: goblin.assetId, count: 1 }] });
    expect(archived.json()).toMatchObject({
      error: { details: { issues: [{ path: ["monsters", 0, "monsterAssetId"], code: "REFERENCE_ARCHIVED" }] } },
    });

    expect((await request(PLAYER, "POST", url, { name: "E" })).statusCode).toBe(403);
    expect((await request(GM, "POST", url, { name: "E", monsters: [{ monsterAssetId: gate.assetId, count: 0 }] })).statusCode).toBe(400);
  });

  it("shows players a shared encounter's frame only: no monsters, phases, reward, difficulty or notes", async () => {
    const gate = await createIn("locations", { name: "Nordtor", type: "SITE" });
    const rovan = await createIn("npcs", { name: "Rovan" });
    const goblin = await createIn("monsters", { name: "Goblin" });
    const encounter = await createOk({
      name: "Hinterhalt",
      locationAssetId: gate.assetId,
      description: "Es wird still.",
      gmNotes: "Vier Goblins.",
      phases: [{ key: "a", name: "Angriff", text: "Pfeile." }],
      monsters: [{ monsterAssetId: goblin.assetId, count: 4 }],
      npcs: [{ npcAssetId: rovan.assetId, side: "ENEMY" }],
      battlemap: { cellsAcross: 24, offsetX: 0, offsetY: 0.5, showGrid: true, color: "LIGHT", opacity: 40 },
    });

    expect((await request(PLAYER, "GET", `${url}/${encounter.id}`)).statusCode).toBe(404);
    expect((await request(PLAYER, "GET", url)).json()).toEqual({ data: [] });

    await share(encounter.assetId);
    const seen = await getOk(encounter.id, PLAYER);

    expect(seen).toEqual({
      view: "PLAYER",
      id: encounter.id,
      assetId: encounter.assetId,
      name: "Hinterhalt",
      summary: null,
      type: "COMBAT",
      state: "PLANNED",
      outcome: null,
      locationAssetId: null,
      updatedAt: expect.any(String),
      descriptionHtml: expect.stringContaining("Es wird still."),
      npcAssetIds: [],
      battlemap: { cellsAcross: 24, offsetX: 0, offsetY: 0.5, showGrid: true, color: "LIGHT", opacity: 40 },
      references: [],
    });

    // Once the place and the person are shared too, players see them; monsters never.
    await share(gate.assetId);
    await share(rovan.assetId);
    expect(await getOk(encounter.id, PLAYER)).toMatchObject({ locationAssetId: gate.assetId, npcAssetIds: [rovan.assetId] });
    expect((await request(PLAYER, "GET", `${url}?involvedAssetId=${gate.assetId}`)).json().data).toHaveLength(1);
    expect((await request(PLAYER, "GET", `${url}?involvedAssetId=${goblin.assetId}`)).json().data).toHaveLength(0);
  });

  it("books the reputation of a victory or defeat once, takes it back when the outcome changes and books nothing on escape", async () => {
    await writeSettings("reputation", { enabled: true, sharePercent: 0 });
    const watch = await createIn("factions", { name: "Nordtorwache", type: "GUARD" });
    const account = await openAccount(watch.assetId);
    let encounter = await createOk({
      name: "Überfall",
      rewards: { reputation: [{ subjectAssetId: watch.assetId, victory: 10, defeat: -5 }] },
    });

    expect((await setState(encounter, "COMPLETED")).statusCode).toBe(400);
    expect((await setState(encounter, "ACTIVE", "VICTORY")).statusCode).toBe(400);

    encounter = await setStateOk(encounter, "ACTIVE");
    expect(encounter.reputation).toBeNull();

    encounter = await setStateOk(encounter, "COMPLETED", "VICTORY");
    expect(encounter).toMatchObject({ state: "COMPLETED", outcome: "VICTORY", reputation: { booked: 1, withdrawn: 0, missing: [] } });
    expect((await accountOf(account.id)).points).toBe(10);

    encounter = await setStateOk(encounter, "COMPLETED", "DEFEAT");
    expect(encounter.reputation).toEqual({ booked: 1, withdrawn: 1, missing: [] });
    const after = await accountOf(account.id);
    expect(after.points).toBe(-5);
    expect(after.entries[0]).toMatchObject({ source: "ENCOUNTER", delta: -5, sourceKey: "DEFEAT", sourceAsset: { name: "Überfall" } });

    encounter = await setStateOk(encounter, "COMPLETED", "ESCAPE");
    expect(encounter.reputation).toEqual({ booked: 0, withdrawn: 1, missing: [] });
    expect((await accountOf(account.id)).points).toBe(0);

    // Winning again books again.
    encounter = await setStateOk(encounter, "COMPLETED", "VICTORY");
    expect((await accountOf(account.id)).points).toBe(10);
    encounter = await setStateOk(encounter, "ACTIVE");
    expect((await accountOf(account.id)).points).toBe(0);

    const stale = await setState({ ...encounter, version: encounter.version - 1 }, "COMPLETED", "VICTORY");
    expect(stale.statusCode).toBe(412);
    expect((await setState(encounter, "COMPLETED", "VICTORY", PLAYER)).statusCode).toBe(403);

    // State and outcome are no fields of the update.
    const patched = await request(GM, "PATCH", `${url}/${encounter.id}`, {
      outcome: "VICTORY",
      expectedVersion: encounter.version,
      expectedAssetVersion: encounter.assetVersion,
    });
    expect(patched.statusCode).toBe(400);
  });

  it("duplicates an encounter as a planned copy", async () => {
    const goblin = await createIn("monsters", { name: "Goblin" });
    const source = await createOk({ name: "Hinterhalt", monsters: [{ monsterAssetId: goblin.assetId, count: 3 }] });
    const resolved = await setStateOk(await setStateOk(source, "ACTIVE"), "COMPLETED", "VICTORY");

    const copied = await request(GM, "POST", `${url}/${resolved.id}/duplicate`, { name: "Hinterhalt II" });
    expectStatus(copied, 201);
    expect(copied.json()).toMatchObject({
      name: "Hinterhalt II",
      state: "PLANNED",
      outcome: null,
      monsters: [{ monsterAssetId: goblin.assetId, count: 3 }],
    });
    expect((await request(PLAYER, "POST", `${url}/${resolved.id}/duplicate`, {})).statusCode).toBe(403);
  });

  it("keeps a place and persons archived since named, in a copy and when the persons change", async () => {
    const gate = await createIn("locations", { name: "Test Nordtor", type: "SITE" });
    const rovan = await createIn("npcs", { name: "Test Rovan" });
    const mira = await createIn("npcs", { name: "Test Mira" });
    const source = await createOk({ name: "Test Hinterhalt", locationAssetId: gate.assetId, npcs: [{ npcAssetId: rovan.assetId, side: "ENEMY" }] });

    expectStatus(await request(GM, "DELETE", `${base}/npcs/${rovan.id}?expectedAssetVersion=${rovan.assetVersion}`), 200);
    expectStatus(await request(GM, "DELETE", `${base}/locations/${gate.id}?expectedAssetVersion=${gate.assetVersion}`), 200);

    const copied = await request(GM, "POST", `${url}/${source.id}/duplicate`, {});
    expectStatus(copied, 201);
    expect(copied.json()).toMatchObject({ locationAssetId: gate.assetId, npcs: [{ npcAssetId: rovan.assetId }] });

    const current = await getOk(source.id);
    const added = await request(GM, "PATCH", `${url}/${source.id}`, {
      expectedVersion: current.version,
      expectedAssetVersion: current.assetVersion,
      npcs: [
        { npcAssetId: rovan.assetId, side: "ENEMY" },
        { npcAssetId: mira.assetId, side: "ALLY" },
      ],
    });
    expectStatus(added, 200);
  });

  it("archives and restores an encounter with the asset version", async () => {
    const encounter = await createOk({ name: "Wache" });
    const archived = await request(GM, "DELETE", `${url}/${encounter.id}?expectedAssetVersion=${encounter.assetVersion}`);

    expectStatus(archived, 200);
    expect((await request(GM, "GET", url)).json().data).toHaveLength(0);
    expect((await request(GM, "GET", `${url}?archived=true`)).json().data).toHaveLength(1);

    const restored = await request(GM, "POST", `${url}/${encounter.id}/restore`, {
      expectedAssetVersion: (archived.json() as EncounterBody).assetVersion,
    });
    expectStatus(restored, 200);
  });
});
