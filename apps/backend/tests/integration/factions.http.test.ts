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

type Ref = { assetId: string; name: string };

type FactionBody = {
  view: "FULL" | "PLAYER";
  id: string;
  assetId: string;
  version: number;
  assetVersion: number;
  name: string;
  status: string;
  type: string;
  state?: string;
  approxMembers?: number | null;
  emblem: string | null;
  motto: string | null;
  goalsHtml: string;
  descriptionHtml: string;
  gmNotes?: string | null;
  secretHtml: string | null;
  seat: Ref | null;
  members: { linkId: string; role: string; person: Ref }[];
  relationships: { linkId: string; direction: string; kind: string; faction: Ref }[];
  leaders?: Ref[];
  memberCount?: number;
  membership?: { linkId: string; role: string } | null;
};

type Created = { id: string; assetId: string; assetVersion: number };

describe("factions", () => {
  const pool = createPgPool(TEST_DB_URL);
  const db = createDrizzleDb(pool);
  let session: ReturnType<typeof buildTestApp>;

  const url = `/api/v1/campaigns/${ID.campaign}/factions`;

  const create = (payload: Record<string, unknown>, as: TestActor = GM) =>
    session.injectAs(as, { method: "POST", url, payload });

  const createOk = async (payload: Record<string, unknown>, as: TestActor = GM) => {
    const response = await create(payload, as);

    expect(response.statusCode).toBe(201);

    return response.json() as FactionBody;
  };

  const get = (id: string, as: TestActor = GM) => session.injectAs(as, { method: "GET", url: `${url}/${id}` });

  const getOk = async (id: string, as: TestActor = GM) => {
    const response = await get(id, as);

    expect(response.statusCode).toBe(200);

    return response.json() as FactionBody;
  };

  const list = async (as: TestActor, query = "") => {
    const response = await session.injectAs(as, { method: "GET", url: `${url}${query}` });

    expect(response.statusCode).toBe(200);

    return (response.json() as { data: FactionBody[] }).data;
  };

  const update = (faction: FactionBody, payload: Record<string, unknown>, as: TestActor = GM) =>
    session.injectAs(as, {
      method: "PATCH",
      url: `${url}/${faction.id}`,
      payload: { expectedVersion: faction.version, expectedAssetVersion: faction.assetVersion, ...payload },
    });

  const createIn = async (path: string, payload: Record<string, unknown>): Promise<Created> => {
    const response = await session.injectAs(GM, {
      method: "POST",
      url: `/api/v1/campaigns/${ID.campaign}/${path}`,
      payload,
    });

    expect(response.statusCode).toBe(201);

    return response.json() as Created;
  };

  const place = (name: string) => createIn("locations", { name, type: "CITY" });
  const person = (name: string) => createIn("npcs", { name });

  const share = async (assetId: string) => {
    const response = await session.injectAs(GM, {
      method: "POST",
      url: `/api/v1/campaigns/${ID.campaign}/shares`,
      payload: { assetId, audience: "ALL_PLAYERS" },
    });

    expect(response.statusCode).toBe(201);
  };

  const link = (sourceAssetId: string, targetAssetId: string, relationType: string, metadata: Record<string, unknown>) =>
    session.injectAs(GM, {
      method: "POST",
      url: `/api/v1/campaigns/${ID.campaign}/assets/${sourceAssetId}/links`,
      payload: { targetAssetId, relationType, metadata },
    });

  const join = async (member: Created, faction: FactionBody, role = "MEMBER") => {
    const response = await link(member.assetId, faction.assetId, "MEMBER_OF", { role });

    expect(response.statusCode).toBe(201);

    return response.json() as { id: string; version: number };
  };

  beforeAll(async () => {
    session = buildTestApp();
    await session.app.ready();
  });

  beforeEach(async () => {
    await db.insert(rulesets).values({
      id: ID.ruleset,
      code: "FACTIONS_MAIN",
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

  describe("writing", () => {
    it("creates a faction with its asset and answers the full view", async () => {
      const harbour = await place("Grauhafen");
      const faction = await createOk({
        name: "Nordtorwache",
        type: "GUARD",
        seatLocationAssetId: harbour.assetId,
        approxMembers: 24,
        emblem: "Ein silberner Turm auf Blau",
        motto: "Wer zahlt, passiert.",
        goals: "Hält **Ordnung** am Nordtor.",
        gmNotes: "Bestechlich.",
      });

      expect(faction).toMatchObject({
        view: "FULL",
        status: "ACTIVE",
        type: "GUARD",
        state: "ACTIVE",
        approxMembers: 24,
        seat: { assetId: harbour.assetId, name: "Grauhafen" },
        members: [],
        relationships: [],
      });
      expect(faction.goalsHtml).toContain("<strong>Ordnung</strong>");
      expect((await list(GM)).map((item) => [item.name, item.seat?.name, item.memberCount])).toEqual([
        ["Nordtorwache", "Grauhafen", 0],
      ]);
    });

    it("needs an active place of the campaign as seat, but keeps naming one archived later", async () => {
      const harbour = await place("Grauhafen");
      const someone = await person("Mira");
      const wrong = await create({ name: "Lost", type: "GUILD", seatLocationAssetId: someone.assetId });

      expect(wrong.statusCode).toBe(409);
      expect(wrong.json().error.details.issues[0]).toMatchObject({
        path: ["seatLocationAssetId"],
        code: "LOCATION_MISSING",
      });

      const faction = await createOk({ name: "Gilde", type: "GUILD", seatLocationAssetId: harbour.assetId });
      const archived = await session.injectAs(GM, {
        method: "DELETE",
        url: `/api/v1/campaigns/${ID.campaign}/locations/${harbour.id}?expectedAssetVersion=${harbour.assetVersion}`,
      });

      expect(archived.statusCode).toBe(200);
      expect((await getOk(faction.id)).seat).toEqual({ assetId: harbour.assetId, name: "Grauhafen" });

      const moved = await create({ name: "Bund", type: "LEAGUE", seatLocationAssetId: harbour.assetId });

      expect(moved.json().error.details.issues[0]).toMatchObject({ code: "LOCATION_ARCHIVED" });
      expect((await update(faction, { state: "WEAKENED" })).statusCode).toBe(200);
    });

    it("keeps a newer value of somebody else as a conflict and lets only GMs and editors write", async () => {
      const faction = await createOk({ name: "Orden", type: "ORDER" });

      expect((await update(faction, { state: "DISSOLVED" }, EDITOR)).statusCode).toBe(200);
      expect((await update(faction, { state: "WEAKENED" })).statusCode).toBe(412);
      expect((await update(faction, { motto: "Licht" })).statusCode).toBe(200);
      expect((await create({ name: "Player made", type: "GUILD" }, PLAYER)).statusCode).toBe(403);
    });

    it("reveals a secret and ends the reveal when the secret goes", async () => {
      const faction = await createOk({ name: "Ring", type: "UNDERGROUND", secret: "Dient dem Fürsten." });
      const revealed = await update(faction, { secretRevealed: true });

      expect(revealed.json()).toMatchObject({ secretRevealedAt: expect.any(String) });

      const cleared = await update(revealed.json() as FactionBody, { secret: null });

      expect(cleared.json()).toMatchObject({ secret: null, secretRevealedAt: null });
      expect((await update(cleared.json() as FactionBody, { secretRevealed: true })).statusCode).toBe(400);
    });

    it("archives and restores a faction", async () => {
      const faction = await createOk({ name: "Orden", type: "ORDER" });
      const archived = await session.injectAs(GM, {
        method: "DELETE",
        url: `${url}/${faction.id}?expectedAssetVersion=${faction.assetVersion}`,
      });

      expect(archived.json()).toMatchObject({ status: "ARCHIVED" });
      expect(await list(GM)).toEqual([]);
      expect((await list(GM, "?archived=true")).map((item) => item.name)).toEqual(["Orden"]);
      expect((await update(archived.json() as FactionBody, { motto: "Licht" })).statusCode).toBe(409);

      const restored = await session.injectAs(GM, {
        method: "POST",
        url: `${url}/${faction.id}/restore`,
        payload: { expectedAssetVersion: (archived.json() as FactionBody).assetVersion },
      });

      expect(restored.json()).toMatchObject({ status: "ACTIVE" });
    });
  });

  describe("members", () => {
    it("are persons linked with a role, leaders first, and list the factions of a person", async () => {
      const guard = await createOk({ name: "Nordtorwache", type: "GUARD" });
      const temple = await createOk({ name: "Tempel", type: "ORDER" });
      const mira = await person("Mira");
      const rovan = await person("Rovan");

      await join(mira, guard);
      await join(rovan, guard, "LEADER");
      await join(rovan, temple);

      expect((await getOk(guard.id)).members.map((member) => [member.person.name, member.role])).toEqual([
        ["Rovan", "LEADER"],
        ["Mira", "MEMBER"],
      ]);
      expect((await list(GM)).map((item) => [item.name, item.leaders?.map((leader) => leader.name), item.memberCount])).toEqual([
        ["Nordtorwache", ["Rovan"], 2],
        ["Tempel", [], 1],
      ]);
      expect(
        (await list(GM, `?memberAssetId=${rovan.assetId}`)).map((item) => [item.name, item.membership?.role]),
      ).toEqual([
        ["Nordtorwache", "LEADER"],
        ["Tempel", "MEMBER"],
      ]);
      // A person belongs to a faction once.
      expect((await link(mira.assetId, guard.assetId, "MEMBER_OF", { role: "LEADER" })).statusCode).toBe(409);
      // Only persons join, only factions are joined.
      expect((await link(guard.assetId, temple.assetId, "MEMBER_OF", { role: "MEMBER" })).statusCode).toBe(400);
    });
  });

  describe("relationships", () => {
    it("are stored once and shown on both sides", async () => {
      const guard = await createOk({ name: "Nordtorwache", type: "GUARD" });
      const ring = await createOk({ name: "Schmugglerring", type: "UNDERGROUND" });

      expect((await link(guard.assetId, ring.assetId, "FACTION_RELATIONSHIP", { kind: "HOSTILE" })).statusCode).toBe(201);
      // The same relationship from the other side is the same relationship.
      expect((await link(ring.assetId, guard.assetId, "FACTION_RELATIONSHIP", { kind: "RIVAL" })).statusCode).toBe(409);

      expect((await getOk(guard.id)).relationships).toEqual([
        expect.objectContaining({ direction: "OUT", kind: "HOSTILE", faction: { assetId: ring.assetId, name: "Schmugglerring" } }),
      ]);
      expect((await getOk(ring.id)).relationships).toEqual([
        expect.objectContaining({ direction: "IN", kind: "HOSTILE", faction: { assetId: guard.assetId, name: "Nordtorwache" } }),
      ]);
    });
  });

  describe("players", () => {
    it("read a faction only once it is shared, without what only the game master knows", async () => {
      const harbour = await place("Grauhafen");
      const faction = await createOk({
        name: "Ring",
        type: "UNDERGROUND",
        state: "WEAKENED",
        approxMembers: 9,
        seatLocationAssetId: harbour.assetId,
        gmNotes: "Bestechlich",
        secret: "Dient dem Fürsten.",
      });
      const mira = await person("Mira");
      const rovan = await person("Rovan");
      const guard = await createOk({ name: "Nordtorwache", type: "GUARD" });

      await join(mira, faction, "LEADER");
      await join(rovan, faction);
      await link(faction.assetId, guard.assetId, "FACTION_RELATIONSHIP", { kind: "HOSTILE" });

      expect((await get(faction.id, PLAYER)).statusCode).toBe(404);
      expect(await list(PLAYER)).toEqual([]);

      await share(faction.assetId);

      const seen = await getOk(faction.id, PLAYER);

      expect(seen).toMatchObject({ view: "PLAYER", name: "Ring", secretHtml: null, seat: null, members: [], relationships: [] });
      expect(seen).not.toHaveProperty("state");
      expect(seen).not.toHaveProperty("approxMembers");
      expect(seen).not.toHaveProperty("gmNotes");
      // Asking for the factions of a person they don't read tells nothing.
      expect(await list(PLAYER, `?memberAssetId=${mira.assetId}`)).toEqual([]);

      await share(mira.assetId);
      await share(harbour.assetId);
      await share(guard.assetId);
      await update(faction, { secretRevealed: true });

      const later = await getOk(faction.id, PLAYER);

      expect(later.seat).toEqual({ assetId: harbour.assetId, name: "Grauhafen" });
      expect(later.members.map((member) => member.person.name)).toEqual(["Mira"]);
      expect(later.relationships.map((item) => item.faction.name)).toEqual(["Nordtorwache"]);
      expect(later.secretHtml).toContain("Fürsten");
      expect((await list(PLAYER)).map((item) => [item.name, item.memberCount, item.leaders?.map((l) => l.name)])).toEqual([
        ["Nordtorwache", 0, []],
        ["Ring", 1, ["Mira"]],
      ]);
      expect((await list(PLAYER, `?memberAssetId=${mira.assetId}`)).map((item) => item.name)).toEqual(["Ring"]);
    });

    it("get the player view as the content of a share", async () => {
      const faction = await createOk({ name: "Ring", type: "UNDERGROUND", gmNotes: "Bestechlich" });

      await share(faction.assetId);

      const shares = await session.injectAs(PLAYER, { method: "GET", url: `/api/v1/campaigns/${ID.campaign}/shares` });
      const shareId = (shares.json() as { data: { id: string }[] }).data[0]?.id;
      const content = await session.injectAs(PLAYER, {
        method: "GET",
        url: `/api/v1/campaigns/${ID.campaign}/shares/${shareId}/content`,
      });

      expect(content.statusCode).toBe(200);
      expect(JSON.stringify(content.json())).not.toContain("Bestechlich");
    });
  });
});
