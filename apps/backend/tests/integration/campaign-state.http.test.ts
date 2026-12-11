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

type Flag = { id: string; version: number; name: string; description: string | null; isSet: boolean; setAt: string | null };

type ErrorBody = { error: { code: string; details: { reason?: string; usages?: { id: string; name: string; assetId: string }[] } } };

describe("story flags of a campaign", () => {
  const pool = createPgPool(TEST_DB_URL);
  const db = createDrizzleDb(pool);
  let session: ReturnType<typeof buildTestApp>;

  const base = `/api/v1/campaigns/${ID.campaign}`;
  const url = `${base}/flags`;

  const request = (as: TestActor, method: "GET" | "POST" | "PATCH" | "DELETE", path: string, payload?: Record<string, unknown>) =>
    session.injectAs(as, { method, url: path, ...(payload ? { payload } : {}) });

  const expectStatus = (response: { statusCode: number; json: () => unknown }, status: number) =>
    expect({ status: response.statusCode, body: response.statusCode === status ? null : response.json() }).toEqual({ status, body: null });

  const createFlag = async (payload: Record<string, unknown>, as: TestActor = GM) => {
    const response = await request(as, "POST", url, payload);

    expectStatus(response, 201);

    return response.json() as Flag;
  };

  const listFlags = async (as: TestActor = GM) => {
    const response = await request(as, "GET", url);

    expectStatus(response, 200);

    return (response.json() as { data: Flag[] }).data;
  };

  const errorOf = (response: { json: () => unknown }) => (response.json() as ErrorBody).error;

  beforeAll(async () => {
    session = buildTestApp();
    await session.app.ready();
  });

  beforeEach(async () => {
    await db.insert(rulesets).values({
      id: ID.ruleset,
      code: "CAMPAIGN_STATE_MAIN",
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

  it("creates, lists, sets, unsets, renames and deletes flags", async () => {
    const pact = await createFlag({ name: "  Pakt gebrochen ", description: "Der Pakt mit dem Nebel ist gebrochen." });
    expect(pact).toMatchObject({ version: 1, name: "Pakt gebrochen", isSet: false, setAt: null });

    const met = await createFlag({ name: "alarm ausgelöst", isSet: true }, EDITOR);
    expect(met.isSet).toBe(true);
    expect(met.setAt).toEqual(expect.any(String));

    // By name, regardless of case.
    expect((await listFlags(EDITOR)).map((flag) => flag.name)).toEqual(["alarm ausgelöst", "Pakt gebrochen"]);

    const set = await request(GM, "PATCH", `${url}/${pact.id}`, { isSet: true, expectedVersion: pact.version });
    expectStatus(set, 200);
    const setFlag = set.json() as Flag;
    expect(setFlag).toMatchObject({ version: 2, isSet: true, setAt: expect.any(String) });

    // The same state again keeps when it was set.
    const renamed = await request(GM, "PATCH", `${url}/${pact.id}`, { name: "Pakt zerbrochen", isSet: true, expectedVersion: 2 });
    expectStatus(renamed, 200);
    expect(renamed.json()).toMatchObject({ version: 3, name: "Pakt zerbrochen", setAt: setFlag.setAt });

    const unset = await request(GM, "PATCH", `${url}/${pact.id}`, { isSet: false, description: null, expectedVersion: 3 });
    expectStatus(unset, 200);
    expect(unset.json()).toMatchObject({ version: 4, isSet: false, setAt: null, description: null });

    expectStatus(await request(GM, "PATCH", `${url}/${pact.id}`, { expectedVersion: 4 }), 400);
    expectStatus(await request(GM, "POST", url, { name: "   " }), 400);

    expectStatus(await request(EDITOR, "DELETE", `${url}/${pact.id}?expectedVersion=4`), 204);
    expect((await listFlags()).map((flag) => flag.name)).toEqual(["alarm ausgelöst"]);
    expectStatus(await request(GM, "PATCH", `${url}/${pact.id}`, { isSet: true, expectedVersion: 4 }), 404);
  });

  it("is only for game masters and editors", async () => {
    const flag = await createFlag({ name: "Tor offen" });

    expectStatus(await request(PLAYER, "GET", url), 404);
    expectStatus(await request(PLAYER, "POST", url, { name: "Eigener Merker" }), 404);
    expectStatus(await request(PLAYER, "PATCH", `${url}/${flag.id}`, { isSet: true, expectedVersion: 1 }), 404);
    expectStatus(await request(PLAYER, "DELETE", `${url}/${flag.id}?expectedVersion=1`), 404);

    // The history is the game master's and the editors'.
    expectStatus(await request(GM, "PATCH", `${url}/${flag.id}`, { isSet: true, expectedVersion: 1 }), 200);
    const history = await request(GM, "GET", `/api/v1/history/campaignFlag/${flag.id}`);
    expectStatus(history, 200);
    expect((history.json() as { data: { field: string }[] }).data.map((entry) => entry.field)).toEqual(
      expect.arrayContaining(["isSet", "setAt"]),
    );
    expectStatus(await request(EDITOR, "GET", `/api/v1/history/campaignFlag/${flag.id}`), 200);
    expectStatus(await request(PLAYER, "GET", `/api/v1/history/campaignFlag/${flag.id}`), 404);
  });

  it("keeps names unique regardless of case and versions strict", async () => {
    const pact = await createFlag({ name: "Pakt gebrochen" });
    const gate = await createFlag({ name: "Tor offen" });

    const twice = await request(GM, "POST", url, { name: "PAKT GEBROCHEN" });
    expectStatus(twice, 409);
    expect(errorOf(twice).details.reason).toBe("nameTaken");

    const renamed = await request(GM, "PATCH", `${url}/${gate.id}`, { name: "pakt gebrochen", expectedVersion: gate.version });
    expectStatus(renamed, 409);
    expect(errorOf(renamed).details.reason).toBe("nameTaken");

    // Its own name in another case is fine.
    expectStatus(await request(GM, "PATCH", `${url}/${pact.id}`, { name: "PAKT gebrochen", expectedVersion: 1 }), 200);

    // A version somebody else moved on is a conflict for every change, also deleting.
    const stale = await request(GM, "PATCH", `${url}/${pact.id}`, { isSet: true, expectedVersion: 1 });
    expectStatus(stale, 412);
    expectStatus(await request(GM, "DELETE", `${url}/${pact.id}?expectedVersion=1`), 412);

    // A deleted flag frees its name.
    expectStatus(await request(GM, "DELETE", `${url}/${pact.id}?expectedVersion=2`), 204);
    await createFlag({ name: "Pakt gebrochen" });
  });

  it("refuses deleting a flag a storyline names until nothing does", async () => {
    const flag = await createFlag({ name: "Pakt gebrochen" });
    const created = await request(GM, "POST", `${base}/storylines`, { name: "Der Nebelpakt" });
    expectStatus(created, 201);
    const storyline = created.json() as { id: string; assetId: string; version: number; assetVersion: number };
    const sectionsUrl = `${base}/storylines/${storyline.id}/sections`;
    const start = (await request(GM, "POST", sectionsUrl, { name: "Spuren", kind: "START" })).json() as { id: string };
    const scene = (
      await request(GM, "POST", sectionsUrl, {
        name: "Am Tor",
        effects: [{ key: "break", outcomeKey: null, note: null, type: "FLAG", flagId: flag.id, set: true }],
      })
    ).json() as { id: string; version: number; assetVersion: number };

    const connected = await request(GM, "PATCH", `${base}/storylines/${storyline.id}`, {
      connections: [
        {
          key: "on",
          fromSectionId: start.id,
          toSectionId: scene.id,
          outcomeKeys: [],
          note: null,
          condition: { type: "NOT", condition: { type: "FLAG", flagId: flag.id } },
        },
      ],
      expectedVersion: storyline.version,
      expectedAssetVersion: storyline.assetVersion,
    });
    expectStatus(connected, 200);

    const inUse = await request(GM, "DELETE", `${url}/${flag.id}?expectedVersion=1`);
    expectStatus(inUse, 409);
    expect(errorOf(inUse).details).toEqual({
      reason: "flagInUse",
      usages: [{ id: storyline.id, name: "Der Nebelpakt", assetId: storyline.assetId }],
    });

    // Without the condition the scene's effect still names it.
    const current = connected.json() as { version: number; assetVersion: number };
    expectStatus(
      await request(GM, "PATCH", `${base}/storylines/${storyline.id}`, {
        connections: [{ key: "on", fromSectionId: start.id, toSectionId: scene.id, outcomeKeys: [], note: null }],
        expectedVersion: current.version,
        expectedAssetVersion: current.assetVersion,
      }),
      200,
    );
    expectStatus(await request(GM, "DELETE", `${url}/${flag.id}?expectedVersion=1`), 409);

    expectStatus(
      await request(GM, "PATCH", `${sectionsUrl}/${scene.id}`, {
        effects: [],
        expectedVersion: scene.version,
        expectedAssetVersion: scene.assetVersion,
      }),
      200,
    );
    expectStatus(await request(GM, "DELETE", `${url}/${flag.id}?expectedVersion=1`), 204);
  });

  it("leaves the flags of an archived campaign as they are, also through the history", async () => {
    const flag = await createFlag({ name: "Pakt gebrochen" });
    const set = await request(GM, "PATCH", `${url}/${flag.id}`, { isSet: true, expectedVersion: 1 });
    expectStatus(set, 200);
    const history = await request(GM, "GET", `/api/v1/history/campaignFlag/${flag.id}`);
    const lastEvent = (history.json() as { data: { eventId: string }[] }).data[0]!.eventId;

    expectStatus(await request(GM, "DELETE", base), 204);

    expectStatus(await request(GM, "POST", url, { name: "Neu" }), 409);
    expectStatus(await request(GM, "PATCH", `${url}/${flag.id}`, { isSet: false, expectedVersion: 2 }), 409);
    expectStatus(await request(GM, "DELETE", `${url}/${flag.id}?expectedVersion=2`), 409);
    expectStatus(await request(GM, "POST", `/api/v1/history/events/${lastEvent}/revert`, {}), 409);
    expect((await listFlags()).map((item) => [item.name, item.isSet])).toEqual([["Pakt gebrochen", true]]);
  });
});
