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

type QuestBody = {
  view: "FULL" | "PLAYER";
  id: string;
  assetId: string;
  version: number;
  assetVersion: number;
  name: string;
  state: string;
  run: number;
  giverAssetId: string | null;
  locationAssetId: string | null;
  gmNotes?: string | null;
  prerequisites?: unknown[];
  goals: { key: string; text: string; done: boolean; hidden?: boolean }[];
  items: { itemAssetId: string; role: string }[];
  rewards: { experience: number | null; items: { itemAssetId: string }[]; reputation?: unknown[] };
  progress: { done: number; total: number };
  references: Ref[];
  reputation?: { booked: number; withdrawn: number; missing: Ref[] } | null;
};

type Created = { id: string; assetId: string; assetVersion: number; version: number };

describe("quests", () => {
  const pool = createPgPool(TEST_DB_URL);
  const db = createDrizzleDb(pool);
  let session: ReturnType<typeof buildTestApp>;

  const base = `/api/v1/campaigns/${ID.campaign}`;
  const url = `${base}/quests`;

  const request = (as: TestActor, method: "GET" | "POST" | "PATCH" | "DELETE", path: string, payload?: Record<string, unknown>) =>
    session.injectAs(as, { method, url: path, ...(payload ? { payload } : {}) });

  const createIn = async (path: string, payload: Record<string, unknown>): Promise<Created> => {
    const response = await request(GM, "POST", `${base}/${path}`, payload);

    expect({ status: response.statusCode, body: response.statusCode === 201 ? null : response.json() }).toEqual({ status: 201, body: null });

    return response.json() as Created;
  };

  const createOk = async (payload: Record<string, unknown>, as: TestActor = GM) => {
    const response = await request(as, "POST", url, payload);

    expect({ status: response.statusCode, body: response.statusCode === 201 ? null : response.json() }).toEqual({ status: 201, body: null });

    return response.json() as QuestBody;
  };

  const getOk = async (id: string, as: TestActor = GM) => {
    const response = await request(as, "GET", `${url}/${id}`);

    expect(response.statusCode).toBe(200);

    return response.json() as QuestBody;
  };

  const setState = (quest: QuestBody, state: string, as: TestActor = GM) =>
    request(as, "POST", `${url}/${quest.id}/state`, { state, expectedVersion: quest.version });

  const setStateOk = async (quest: QuestBody, state: string) => {
    const response = await setState(quest, state);

    expect({ status: response.statusCode, body: response.statusCode === 200 ? null : response.json() }).toEqual({ status: 200, body: null });

    return response.json() as QuestBody;
  };

  const enableReputation = async () => {
    const settings = (await request(GM, "GET", `${base}/settings`)).json() as { version: number };
    const response = await request(GM, "PATCH", `${base}/settings/reputation`, {
      enabled: true,
      sharePercent: 0,
      expectedVersion: settings.version,
    });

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
      entries: { source: string; delta: number; sourceKey: string | null; sourceAsset: { name: string } | null; reversesEntryId: string | null }[];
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
      code: "QUESTS_MAIN",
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

  it("creates a quest naming its giver, place, items and rewards, and keeps the items in use", async () => {
    const rovan = await createIn("npcs", { name: "Rovan" });
    const gate = await createIn("locations", { name: "Nordtor", type: "SITE" });
    const seal = await createIn("items", { name: "Siegel", category: "ADVENTURING_GEAR" });
    const potion = await createIn("items", { name: "Heiltrank", category: "ADVENTURING_GEAR" });
    const watch = await createIn("factions", { name: "Nordtorwache", type: "GUARD" });
    const earlier = await createOk({ name: "Das verlorene Buch" });

    const quest = await createOk(
      {
        name: "Das Siegel des Nordtors",
        type: "MAIN",
        giverAssetId: rovan.assetId,
        locationAssetId: gate.assetId,
        description: "Finde heraus, was das **Siegel** bedeutet.",
        gmNotes: "Rovan weiß mehr.",
        goals: [
          { key: "show", text: "Rovan das Siegel zeigen", done: true, optional: false, hidden: false },
          { key: "open", text: "Das Tor öffnen", done: false, optional: false, hidden: true },
        ],
        prerequisites: [
          { key: "level", kind: "LEVEL", level: 5 },
          { key: "book", kind: "QUEST", questAssetId: earlier.assetId, state: "COMPLETED" },
        ],
        items: [{ itemAssetId: seal.assetId, role: "NEEDED" }],
        rewards: {
          experience: 1200,
          coins: [{ currency: "GP", amount: 50 }],
          items: [{ itemAssetId: potion.assetId, quantity: 2 }],
          other: "Rovans Vertrauen",
          reputation: [{ subjectAssetId: watch.assetId, success: 15, failure: -10 }],
        },
      },
      EDITOR,
    );

    expect(quest).toMatchObject({ view: "FULL", type: "MAIN", state: "PLANNED", run: 1, progress: { done: 1, total: 2 } });
    expect(quest.references.map((ref) => ref.name).sort()).toEqual(
      ["Das verlorene Buch", "Heiltrank", "Nordtor", "Nordtorwache", "Rovan", "Siegel"].sort(),
    );

    // The items are in use: neither the quest item nor the reward can be archived.
    for (const item of [seal, potion]) {
      const archived = await request(GM, "DELETE", `${base}/items/${item.id}?expectedAssetVersion=${item.assetVersion}`);
      expect(archived.statusCode).toBe(409);
    }
  });

  it("refuses content of the wrong kind, of nowhere or archived at its field", async () => {
    const gate = await createIn("locations", { name: "Nordtor", type: "SITE" });
    const rovan = await createIn("npcs", { name: "Rovan" });

    const wrongKind = await request(GM, "POST", url, { name: "Q", giverAssetId: gate.assetId });
    expect(wrongKind.statusCode).toBe(409);
    expect(wrongKind.json()).toMatchObject({
      error: { details: { issues: [{ path: ["giverAssetId"], code: "REFERENCE_MISSING" }] } },
    });

    const archived = await request(GM, "DELETE", `${base}/npcs/${rovan.id}?expectedAssetVersion=${rovan.assetVersion}`);
    expect(archived.statusCode).toBe(200);
    const archivedGiver = await request(GM, "POST", url, { name: "Q", giverAssetId: rovan.assetId });
    expect(archivedGiver.json()).toMatchObject({
      error: { details: { issues: [{ path: ["giverAssetId"], code: "REFERENCE_ARCHIVED" }] } },
    });

    const players = await request(PLAYER, "POST", url, { name: "Q" });
    expect(players.statusCode).toBe(403);
  });

  it("shows players a shared quest without notes, prerequisites, reputation, hidden goals or what they don't read", async () => {
    const rovan = await createIn("npcs", { name: "Rovan" });
    const watch = await createIn("factions", { name: "Nordtorwache", type: "GUARD" });
    const quest = await createOk({
      name: "Die verschwundene Patrouille",
      giverAssetId: rovan.assetId,
      gmNotes: "Veyras Leute.",
      goals: [
        { key: "search", text: "Den Wehrgang absuchen", done: true, optional: false, hidden: false },
        { key: "vault", text: "Das Gewölbe finden", done: false, optional: false, hidden: true },
      ],
      prerequisites: [{ key: "other", kind: "OTHER", text: "Am alten Tor gewesen" }],
      rewards: { experience: 600, reputation: [{ subjectAssetId: watch.assetId, success: 10, failure: null }] },
    });

    expect((await request(PLAYER, "GET", `${url}/${quest.id}`)).statusCode).toBe(404);
    expect((await request(PLAYER, "GET", url)).json()).toEqual({ data: [] });

    await share(quest.assetId);
    const seen = await getOk(quest.id, PLAYER);

    expect(seen).toMatchObject({ view: "PLAYER", giverAssetId: null, references: [], progress: { done: 1, total: 1 } });
    expect(seen.goals).toEqual([{ key: "search", text: "Den Wehrgang absuchen", done: true, optional: false }]);
    expect(seen.rewards).toEqual({ experience: 600, coins: [], items: [], other: null });
    expect(seen).not.toHaveProperty("gmNotes");
    expect(seen).not.toHaveProperty("prerequisites");

    // Once the giver is shared too, players see who hands the quest out.
    await share(rovan.assetId);
    expect(await getOk(quest.id, PLAYER)).toMatchObject({
      giverAssetId: rovan.assetId,
      references: [{ assetId: rovan.assetId, assetType: "NPC", name: "Rovan" }],
    });
  });

  it("books the reputation of an outcome once, takes it back when the outcome is left and books the other one", async () => {
    await enableReputation();
    const watch = await createIn("factions", { name: "Nordtorwache", type: "GUARD" });
    const smugglers = await createIn("factions", { name: "Schmuggler", type: "UNDERGROUND" });
    const account = await openAccount(watch.assetId);
    let quest = await createOk({
      name: "Das Siegel",
      rewards: {
        reputation: [
          { subjectAssetId: watch.assetId, success: 15, failure: -10 },
          { subjectAssetId: smugglers.assetId, success: -5, failure: null },
        ],
      },
    });

    quest = await setStateOk(quest, "ACCEPTED");
    expect(quest.reputation).toBeNull();

    quest = await setStateOk(quest, "COMPLETED");
    expect(quest.reputation).toEqual({
      booked: 1,
      withdrawn: 0,
      // Without an account the smugglers get nothing; the answer names them.
      missing: [{ assetId: smugglers.assetId, assetType: "FACTION", name: "Schmuggler" }],
    });
    expect((await accountOf(account.id)).points).toBe(15);

    // Leaving the outcome takes it back, failing books the failure.
    quest = await setStateOk(quest, "FAILED");
    expect(quest.reputation).toEqual({ booked: 1, withdrawn: 1, missing: [] });
    const after = await accountOf(account.id);
    expect(after.points).toBe(-10);
    expect(after.entries[0]).toMatchObject({ source: "QUEST", delta: -10, sourceKey: "1:FAILED", sourceAsset: { name: "Das Siegel" } });

    quest = await setStateOk(quest, "ACCEPTED");
    expect((await accountOf(account.id)).points).toBe(0);

    // A stale version is refused before anything is booked.
    const stale = await setState({ ...quest, version: quest.version - 1 }, "COMPLETED");
    expect(stale.statusCode).toBe(412);
    expect((await accountOf(account.id)).points).toBe(0);

    // State and run are no fields of the update.
    const patched = await request(GM, "PATCH", `${url}/${quest.id}`, {
      state: "COMPLETED",
      expectedVersion: quest.version,
      expectedAssetVersion: quest.assetVersion,
    });
    expect(patched.statusCode).toBe(400);

    expect((await setState(quest, "COMPLETED", PLAYER)).statusCode).toBe(403);
  });

  it("books nothing while the campaign keeps no reputation", async () => {
    const watch = await createIn("factions", { name: "Nordtorwache", type: "GUARD" });
    const quest = await createOk({ name: "Q", rewards: { reputation: [{ subjectAssetId: watch.assetId, success: 5, failure: null }] } });

    expect((await setStateOk(quest, "COMPLETED")).reputation).toBeNull();
  });

  it("runs a repeatable quest again with every goal open, books each run, and stops at the number of runs", async () => {
    await enableReputation();
    const watch = await createIn("factions", { name: "Nordtorwache", type: "GUARD" });
    const account = await openAccount(watch.assetId);
    const once = await createOk({ name: "Einmal" });
    const done = await setStateOk(once, "COMPLETED");

    expect((await request(GM, "POST", `${url}/${done.id}/rerun`, { expectedVersion: done.version })).json()).toMatchObject({
      error: { details: { reason: "notRepeatable" } },
    });

    let quest = await createOk({
      name: "Patrouille",
      repeatable: true,
      maxRuns: 2,
      goals: [{ key: "walk", text: "Den Pfad abgehen", done: false, optional: false, hidden: false }],
      rewards: { reputation: [{ subjectAssetId: watch.assetId, success: 5, failure: null }] },
    });

    expect((await request(GM, "POST", `${url}/${quest.id}/rerun`, { expectedVersion: quest.version })).json()).toMatchObject({
      error: { details: { reason: "notFinished" } },
    });

    quest = (await request(GM, "PATCH", `${url}/${quest.id}`, {
      goals: [{ key: "walk", text: "Den Pfad abgehen", done: true, optional: false, hidden: false }],
      expectedVersion: quest.version,
      expectedAssetVersion: quest.assetVersion,
    })).json() as QuestBody;
    quest = await setStateOk(quest, "COMPLETED");

    const rerun = await request(GM, "POST", `${url}/${quest.id}/rerun`, { expectedVersion: quest.version });
    expect(rerun.statusCode).toBe(200);
    quest = rerun.json() as QuestBody;
    expect(quest).toMatchObject({ run: 2, state: "OFFERED", progress: { done: 0, total: 1 } });

    quest = await setStateOk(quest, "COMPLETED");
    expect((await accountOf(account.id)).points).toBe(10);

    expect((await request(GM, "POST", `${url}/${quest.id}/rerun`, { expectedVersion: quest.version })).json()).toMatchObject({
      error: { details: { reason: "maxRuns" } },
    });

    // The number of runs can't go below the runs already made.
    const lowered = await request(GM, "PATCH", `${url}/${quest.id}`, {
      maxRuns: 1,
      expectedVersion: quest.version,
      expectedAssetVersion: quest.assetVersion,
    });
    expect(lowered.statusCode).toBe(400);
  });

  it("changes a quest with both versions, keeps unsent parts and refuses a field somebody else changed", async () => {
    const quest = await createOk({
      name: "Licht im Tempel",
      goals: [{ key: "oil", text: "Öl holen", done: false, optional: false, hidden: false }],
      rewards: { experience: 100 },
    });

    const changed = await request(EDITOR, "PATCH", `${url}/${quest.id}`, {
      name: "Licht im alten Tempel",
      goals: [
        { key: "oil", text: "Öl holen", done: true, optional: false, hidden: false },
        { key: "lamp", text: "Die Lampe entzünden", done: false, optional: true, hidden: false },
      ],
      expectedVersion: quest.version,
      expectedAssetVersion: quest.assetVersion,
    });

    expect(changed.statusCode).toBe(200);
    expect(changed.json()).toMatchObject({
      name: "Licht im alten Tempel",
      progress: { done: 1, total: 2 },
      rewards: { experience: 100 },
      state: "PLANNED",
    });

    // A field somebody else changed since is a conflict; one nobody touched is merged.
    const stale = await request(GM, "PATCH", `${url}/${quest.id}`, {
      goals: [],
      expectedVersion: quest.version,
      expectedAssetVersion: quest.assetVersion,
    });
    expect(stale.statusCode).toBe(412);
    const merged = await request(GM, "PATCH", `${url}/${quest.id}`, {
      rewards: { experience: 200 },
      expectedVersion: quest.version,
      expectedAssetVersion: quest.assetVersion,
    });
    expect(merged.json()).toMatchObject({ name: "Licht im alten Tempel", rewards: { experience: 200 }, progress: { total: 2 } });

    const players = await request(PLAYER, "PATCH", `${url}/${quest.id}`, {
      name: "X",
      expectedVersion: (merged.json() as QuestBody).version,
      expectedAssetVersion: (merged.json() as QuestBody).assetVersion,
    });
    expect(players.statusCode).toBe(403);
  });

  it("archives and restores a quest, and lists archived quests on request", async () => {
    const quest = await createOk({ name: "Der alte Turm" });
    const archived = await request(GM, "DELETE", `${url}/${quest.id}?expectedAssetVersion=${quest.assetVersion}`);

    expect(archived.json()).toMatchObject({ status: "ARCHIVED" });
    expect((await request(GM, "GET", url)).json()).toEqual({ data: [] });
    expect(((await request(GM, "GET", `${url}?archived=true`)).json() as { data: { name: string }[] }).data.map((item) => item.name)).toEqual([
      "Der alte Turm",
    ]);

    const archivedBody = archived.json() as QuestBody;
    const blocked = await request(GM, "PATCH", `${url}/${quest.id}`, {
      name: "Neu",
      expectedVersion: archivedBody.version,
      expectedAssetVersion: archivedBody.assetVersion,
    });
    expect(blocked.statusCode).toBe(409);

    const restored = await request(GM, "POST", `${url}/${quest.id}/restore`, { expectedAssetVersion: archivedBody.assetVersion });
    expect(restored.json()).toMatchObject({ status: "ACTIVE" });
  });

  it("finds the quest of an asset and the quests a person, faction or place is involved in", async () => {
    const rovan = await createIn("npcs", { name: "Rovan" });
    const watch = await createIn("factions", { name: "Nordtorwache", type: "GUARD" });
    const gate = await createIn("locations", { name: "Nordtor", type: "SITE" });
    const given = await createOk({ name: "Gegeben", giverAssetId: rovan.assetId });
    await createOk({ name: "Abgegeben", giverAssetId: watch.assetId, handInAssetId: rovan.assetId });
    await createOk({ name: "Am Tor", locationAssetId: gate.assetId });

    const names = async (query: string, as: TestActor = GM) =>
      ((await request(as, "GET", `${url}${query}`)).json() as { data: { name: string }[] }).data.map((item) => item.name);

    expect(await names(`?assetId=${given.assetId}`)).toEqual(["Gegeben"]);
    expect(await names(`?involvedAssetId=${rovan.assetId}`)).toEqual(["Abgegeben", "Gegeben"]);
    expect(await names(`?involvedAssetId=${watch.assetId}`)).toEqual(["Abgegeben"]);
    expect(await names(`?involvedAssetId=${gate.assetId}`)).toEqual(["Am Tor"]);

    // Players learn nothing about a person they don't read through the filter, not even of shared quests.
    await share(given.assetId);
    expect(await names(`?involvedAssetId=${rovan.assetId}`, PLAYER)).toEqual([]);
    await share(rovan.assetId);
    expect(await names(`?involvedAssetId=${rovan.assetId}`, PLAYER)).toEqual(["Gegeben"]);
  });

  it("names where a quest is used", async () => {
    const quest = await createOk({ name: "Der alte Turm" });
    const tower = await createIn("locations", { name: "Turm", type: "BUILDING" });
    const linked = await request(GM, "POST", `${base}/assets/${tower.assetId}/links`, {
      targetAssetId: quest.assetId,
      relationType: "RELATED_TO",
    });
    expect(linked.statusCode).toBe(201);

    const usages = await request(GM, "GET", `${url}/${quest.id}/usages`);
    expect(usages.statusCode).toBe(200);
    expect(JSON.stringify(usages.json())).toContain(tower.assetId);
    expect((await request(PLAYER, "GET", `${url}/${quest.id}/usages`)).statusCode).toBe(404);
  });
});
