import { createDrizzleDb, createPgPool } from "#core/db/pool";
import { campaignMemberships, campaigns, rulesets, users } from "#core/db/schema";
import { buildTestApp, type TestActor } from "#test/helpers/buildTestApp";

const TEST_DB_URL =
  process.env.TEST_DATABASE_URL ?? "postgres://postgres:postgres@127.0.0.1:5321/dnd_campaign_manager_test";

const ID = {
  ruleset: "10000000-0000-4000-8000-000000002024",
  gm: "a0000000-0000-4000-8000-000000000001",
  player: "a0000000-0000-4000-8000-000000000002",
  otherPlayer: "a0000000-0000-4000-8000-000000000003",
  editor: "a0000000-0000-4000-8000-000000000004",
  foreignGm: "a0000000-0000-4000-8000-000000000005",
  campaign: "c0000000-0000-4000-8000-00000000000a",
  foreignCampaign: "c0000000-0000-4000-8000-00000000000b",
  playerMember: "b0000000-0000-4000-8000-000000000002",
  otherPlayerMember: "b0000000-0000-4000-8000-000000000003",
} as const;

const actor = (actorId: string): TestActor => ({ actorId, systemRole: "USER" });

const GM = actor(ID.gm);
const EDITOR = actor(ID.editor);
const PLAYER = actor(ID.player);
const OTHER_PLAYER = actor(ID.otherPlayer);
const FOREIGN_GM = actor(ID.foreignGm);

type Ref = { id: string; assetId: string; name: string; type: string };

type LocationBody = {
  view: "FULL" | "PLAYER";
  id: string;
  assetId: string;
  version: number;
  assetVersion: number;
  name: string;
  status: string;
  parentId: string | null;
  type: string;
  accessibility: string;
  accessCondition: string | null;
  epithet: string | null;
  condition: string;
  description: string;
  descriptionHtml: string;
  gmNotes?: string | null;
  secret?: string | null;
  secretHtml: string | null;
  secretRevealedAt?: string | null;
  connections?: { key: string; targetId: string }[];
  path: Ref[];
  ways: { key: string; direction: string; place: Ref; note?: string | null }[];
  merged?: string[];
};

describe("locations", () => {
  const pool = createPgPool(TEST_DB_URL);
  const db = createDrizzleDb(pool);
  let session: ReturnType<typeof buildTestApp>;

  const url = (campaignId: string = ID.campaign) => `/api/v1/campaigns/${campaignId}/locations`;

  const create = (payload: Record<string, unknown>, as: TestActor = GM, campaignId?: string) =>
    session.injectAs(as, { method: "POST", url: url(campaignId), payload });

  const createOk = async (payload: Record<string, unknown>, as: TestActor = GM, campaignId?: string) => {
    const response = await create(payload, as, campaignId);

    expect(response.statusCode).toBe(201);

    return response.json() as LocationBody;
  };

  const get = (id: string, as: TestActor = GM) => session.injectAs(as, { method: "GET", url: `${url()}/${id}` });

  const getOk = async (id: string, as: TestActor = GM) => {
    const response = await get(id, as);

    expect(response.statusCode).toBe(200);

    return response.json() as LocationBody;
  };

  const list = async (as: TestActor, query = "") => {
    const response = await session.injectAs(as, { method: "GET", url: `${url()}${query}` });

    expect(response.statusCode).toBe(200);

    return (response.json() as { data: LocationBody[] }).data;
  };

  const update = (location: LocationBody, payload: Record<string, unknown>, as: TestActor = GM) =>
    session.injectAs(as, {
      method: "PATCH",
      url: `${url()}/${location.id}`,
      payload: { expectedVersion: location.version, expectedAssetVersion: location.assetVersion, ...payload },
    });

  const archive = (location: LocationBody, as: TestActor = GM) =>
    session.injectAs(as, {
      method: "DELETE",
      url: `${url()}/${location.id}?expectedAssetVersion=${location.assetVersion}`,
    });

  const restore = (location: LocationBody) =>
    session.injectAs(GM, {
      method: "POST",
      url: `${url()}/${location.id}/restore`,
      payload: { expectedAssetVersion: location.assetVersion },
    });

  const share = async (assetId: string, payload: Record<string, unknown> = { audience: "ALL_PLAYERS" }) => {
    const response = await session.injectAs(GM, {
      method: "POST",
      url: `/api/v1/campaigns/${ID.campaign}/shares`,
      payload: { assetId, ...payload },
    });

    expect(response.statusCode).toBe(201);

    return response.json() as { id: string };
  };

  /** World › Region › City › Building, all of the campaign. */
  const hierarchy = async () => {
    const world = await createOk({ name: "Elaria", type: "WORLD" });
    const region = await createOk({ name: "Nordmark", type: "REGION", parentId: world.id });
    const city = await createOk({ name: "Grauhafen", type: "CITY", parentId: region.id });
    const inn = await createOk({ name: "Zum Kupferkrug", type: "BUILDING", parentId: city.id });

    return { world, region, city, inn };
  };

  beforeAll(async () => {
    session = buildTestApp();
    await session.app.ready();
  });

  beforeEach(async () => {
    await db.insert(rulesets).values({
      id: ID.ruleset,
      code: "LOCATIONS_MAIN",
      name: "Ruleset",
      status: "ACTIVE",
      editionYear: 2024,
      sourceReference: {},
      licenseCode: "TEST",
    });
    await db.insert(users).values(
      [ID.gm, ID.player, ID.otherPlayer, ID.editor, ID.foreignGm].map((id) => ({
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
      { id: ID.playerMember, campaignId: ID.campaign, userId: ID.player, role: "PLAYER", createdBy: ID.gm },
      { id: ID.otherPlayerMember, campaignId: ID.campaign, userId: ID.otherPlayer, role: "PLAYER", createdBy: ID.gm },
      { campaignId: ID.foreignCampaign, userId: ID.foreignGm, role: "EDITOR", createdBy: ID.foreignGm },
    ]);
  });

  afterAll(async () => {
    await session.app.close();
    await pool.end();
  });

  describe("hierarchy", () => {
    it("creates places inside each other and answers with their path", async () => {
      const { world, region, city, inn } = await hierarchy();

      expect(inn).toMatchObject({
        view: "FULL",
        type: "BUILDING",
        parentId: city.id,
        accessibility: "OPEN",
        condition: "INTACT",
        status: "ACTIVE",
      });
      expect(inn.path.map((place) => place.name)).toEqual(["Elaria", "Nordmark", "Grauhafen"]);
      expect((await list(GM)).map((place) => [place.name, place.parentId])).toEqual([
        ["Elaria", null],
        ["Grauhafen", region.id],
        ["Nordmark", world.id],
        ["Zum Kupferkrug", city.id],
      ]);
    });

    it("keeps a place out of places of its own level or below", async () => {
      const { region, city, inn } = await hierarchy();

      // A city inside a building, a region inside a city.
      const wrong = await create({ name: "Hafen", type: "CITY", parentId: inn.id });

      expect(wrong.statusCode).toBe(409);
      expect(wrong.json().error.details.issues).toEqual([expect.objectContaining({ path: ["parentId"], code: "PARENT_LEVEL" })]);
      expect((await update(region, { parentId: city.id })).statusCode).toBe(409);

      // Any kind may stand at the top; a room may lie straight in a city.
      expect((await create({ name: "Lost cave", type: "CAVE" })).statusCode).toBe(201);
      expect((await create({ name: "Cellar", type: "ROOM", parentId: city.id })).statusCode).toBe(201);
    });

    it("lets a site lie in a district, but no place inside itself", async () => {
      const { city } = await hierarchy();
      const district = await createOk({ name: "Brunnenviertel", type: "DISTRICT", parentId: city.id });
      const site = await createOk({ name: "Salzbrunnen", type: "SITE", parentId: district.id });
      const circle = await update(district, { parentId: site.id });

      expect(site.parentId).toBe(district.id);
      expect(circle.statusCode).toBe(409);
      expect(circle.json().error.details.issues).toEqual([expect.objectContaining({ path: ["parentId"], code: "PARENT_CIRCLE" })]);
      expect((await create({ name: "Grotte", type: "CAVE", parentId: district.id })).statusCode).toBe(409);
    });

    it("checks the places inside again when a place changes its kind", async () => {
      const { city } = await hierarchy();
      const response = await update(city, { type: "ROOM" });

      expect(response.statusCode).toBe(409);
      expect((await getOk(city.id)).type).toBe("CITY");
    });

    it("moves a place to another parent", async () => {
      const { world, region, inn } = await hierarchy();
      const harbour = await createOk({ name: "Weißwasser", type: "CITY", parentId: region.id });
      const moved = await update(inn, { parentId: harbour.id });

      expect(moved.statusCode).toBe(200);
      expect((moved.json() as LocationBody).path.map((place) => place.id)).toEqual([world.id, region.id, harbour.id]);
    });

    it("refuses parents of another campaign and unknown ones", async () => {
      const foreign = await createOk({ name: "Foreign", type: "WORLD" }, FOREIGN_GM, ID.foreignCampaign);

      expect((await create({ name: "Nordmark", type: "REGION", parentId: foreign.id })).statusCode).toBe(409);

      // An unknown place is named at the field like the others, before the foreign key refuses it.
      const unknown = await create({ name: "Nordmark", type: "REGION", parentId: "d0000000-0000-4000-8000-000000000001" });

      expect(unknown.statusCode).toBe(409);
      expect(unknown.json().error.details.issues).toEqual([
        expect.objectContaining({ path: ["parentId"], code: "PARENT_MISSING" }),
      ]);

      const world = await createOk({ name: "Elaria", type: "WORLD" });
      const moved = await update(world, { parentId: "d0000000-0000-4000-8000-000000000001" });

      expect(moved.statusCode).toBe(409);
      expect(moved.json().error.details.issues).toEqual([
        expect.objectContaining({ path: ["parentId"], code: "PARENT_MISSING" }),
      ]);
    });

    it("keeps a place with active places inside from being archived", async () => {
      const { city, inn } = await hierarchy();
      const refused = await archive(city);

      expect(refused.statusCode).toBe(409);
      expect(refused.json().error.details.blockingUsages).toEqual([
        expect.objectContaining({ assetId: inn.assetId }),
      ]);

      const archivedInn = await archive(inn);

      expect(archivedInn.statusCode).toBe(200);
      const archivedCity = await archive(await getOk(city.id));

      expect(archivedCity.statusCode).toBe(200);
      expect((await list(GM)).map((place) => place.name)).toEqual(["Elaria", "Nordmark"]);
      expect((await list(GM, "?archived=true")).map((place) => place.name)).toEqual(["Grauhafen", "Zum Kupferkrug"]);

      // Inside an archived place nothing comes back.
      expect((await restore(archivedInn.json() as LocationBody)).statusCode).toBe(409);
      expect((await restore(archivedCity.json() as LocationBody)).statusCode).toBe(200);
      expect((await restore(await getOk(inn.id))).statusCode).toBe(200);
    });
  });

  describe("fields", () => {
    it("checks accessibility, secret and texts and merges changes of others", async () => {
      const { city } = await hierarchy();

      expect((await create({ name: "Open", type: "SITE", accessCondition: "Key" })).statusCode).toBe(400);
      expect((await update(city, { secretRevealed: true })).statusCode).toBe(400);

      const hidden = await update(city, {
        accessibility: "HIDDEN",
        accessCondition: "Ask the ferryman",
        secret: "The harbour master is a **smuggler**.",
        gmNotes: "Keep it quiet",
        description: "Fog over the *quays*.",
        epithet: "Die Nebelstadt",
      });

      expect(hidden.statusCode).toBe(200);

      const changed = hidden.json() as LocationBody;

      expect(changed).toMatchObject({
        descriptionHtml: "<p>Fog over the <em>quays</em>.</p>\n",
        secretHtml: "<p>The harbour master is a <strong>smuggler</strong>.</p>\n",
        secretRevealedAt: null,
      });

      // Somebody else changed the condition meanwhile: kept, the description goes through.
      expect((await update(changed, { condition: "DAMAGED" })).statusCode).toBe(200);

      const merged = await update(changed, { condition: "DESTROYED", description: "Ashes." });

      expect(merged.statusCode).toBe(412);

      const accessOnly = await update(changed, { accessibility: "OPEN", accessCondition: null });

      expect(accessOnly.statusCode).toBe(200);
      expect(accessOnly.json()).toMatchObject({ condition: "DAMAGED", accessibility: "OPEN" });
    });

    it("clears the other field of a pair with it", async () => {
      const { city } = await hierarchy();
      const revealed = await update(city, {
        accessibility: "RESTRICTED",
        accessCondition: "A pass of the guild",
        secret: "Smugglers.",
        secretRevealed: true,
      });

      expect(revealed.statusCode).toBe(200);

      // Without a secret nothing is revealed; an open place has no condition of entry.
      const cleared = await update(revealed.json() as LocationBody, { secret: null, accessibility: "OPEN" });

      expect(cleared.statusCode).toBe(200);
      expect(cleared.json()).toMatchObject({
        secret: null,
        secretRevealedAt: null,
        accessibility: "OPEN",
        accessCondition: null,
      });

      // Sent explicitly, a contradiction is still refused.
      const contradicting = await update(cleared.json() as LocationBody, { secret: null, secretRevealed: true });

      expect(contradicting.statusCode).toBe(400);
    });

    it("keeps a revealed secret revealed when its text changes", async () => {
      const { city } = await hierarchy();
      const revealed = (await update(city, { secret: "Smugglers.", secretRevealed: true })).json() as LocationBody;
      const changed = await update(revealed, { secret: "Smugglers and a spy." });

      expect(changed.statusCode).toBe(200);
      expect(changed.json()).toMatchObject({ secretRevealedAt: revealed.secretRevealedAt });
      expect((await getOk(city.id, GM)).secretHtml).toContain("spy");
    });

    it("refuses writes by players", async () => {
      const { city } = await hierarchy();

      expect((await create({ name: "Mine", type: "WORLD" }, PLAYER)).statusCode).toBe(403);
      expect((await update(city, { description: "Mine" }, PLAYER)).statusCode).toBe(403);
      expect((await archive(city, PLAYER)).statusCode).toBe(403);
      expect((await update(city, { description: "Ours" }, EDITOR)).statusCode).toBe(200);
    });
  });

  describe("connections", () => {
    it("shows ways in both directions with the place at the other end", async () => {
      const { city, inn } = await hierarchy();
      const village = await createOk({
        name: "Morgenhain",
        type: "VILLAGE",
        parentId: city.parentId,
        connections: [
          {
            key: "road",
            targetId: city.id,
            kind: "TRADE_ROAD",
            travelMinutes: 480,
            travelMode: "FOOT",
            danger: "LOW",
            bidirectional: true,
            note: "Toll at the bridge",
          },
        ],
      });

      expect(village.ways).toEqual([
        expect.objectContaining({ key: "road", direction: "OUT", place: expect.objectContaining({ id: city.id }) }),
      ]);
      expect((await getOk(city.id)).ways).toEqual([
        expect.objectContaining({ key: "road", direction: "IN", travelMinutes: 480, place: expect.objectContaining({ id: village.id }) }),
      ]);

      const way = { kind: "PATH", travelMinutes: null, travelMode: null, danger: null, bidirectional: true, note: null };

      expect((await create({ name: "Loop", type: "SITE", connections: [{ key: "a", targetId: inn.id, ...way }, { key: "b", targetId: inn.id, ...way }] })).statusCode).toBe(400);
      expect((await update(village, { connections: [{ key: "self", targetId: village.id, ...way }] })).statusCode).toBe(400);

      const foreign = await createOk({ name: "Foreign", type: "WORLD" }, FOREIGN_GM, ID.foreignCampaign);

      expect((await create({ name: "Bridge", type: "SITE", connections: [{ key: "x", targetId: foreign.id, ...way }] })).statusCode).toBe(409);
    });
  });

  describe("players", () => {
    it("read only shared places, hanging below the nearest place they read", async () => {
      const { world, region, city, inn } = await hierarchy();

      expect(await list(PLAYER)).toEqual([]);
      expect((await get(city.id, PLAYER)).statusCode).toBe(404);

      await share(world.assetId);
      await share(city.assetId);

      const seen = await list(PLAYER);

      expect(seen.map((place) => [place.view, place.name, place.parentId])).toEqual([
        ["PLAYER", "Elaria", null],
        // Nordmark isn't shared: Grauhafen hangs below Elaria.
        ["PLAYER", "Grauhafen", world.id],
      ]);
      expect(seen[0]).not.toHaveProperty("status");
      expect((await get(region.id, PLAYER)).statusCode).toBe(404);
      expect((await get(inn.id, PLAYER)).statusCode).toBe(404);
    });

    it("get the player view: no GM notes, the secret once revealed, how a hidden place is found never", async () => {
      const { world, city, inn } = await hierarchy();
      const changed = await update(city, {
        accessibility: "HIDDEN",
        accessCondition: "Ask the ferryman",
        secret: "Smugglers",
        gmNotes: "Keep it quiet",
        connections: [
          { key: "inn", targetId: inn.id, kind: "PATH", travelMinutes: 5, travelMode: "FOOT", danger: null, bidirectional: true, note: "Back door" },
          { key: "world", targetId: world.id, kind: "SEA_ROUTE", travelMinutes: null, travelMode: "SHIP", danger: "HIGH", bidirectional: false, note: "Pirates" },
        ],
      });

      expect(changed.statusCode).toBe(200);
      await share(city.assetId, { audience: "SELECTED_PLAYERS", recipientMemberIds: [ID.playerMember] });
      await share(world.assetId);

      const seen = await getOk(city.id, PLAYER);

      expect(seen).toMatchObject({
        view: "PLAYER",
        name: "Grauhafen",
        accessibility: "HIDDEN",
        accessCondition: null,
        secretHtml: null,
        parentId: world.id,
      });
      expect(seen).not.toHaveProperty("gmNotes");
      expect(seen).not.toHaveProperty("secret");
      expect(seen.path.map((place) => place.name)).toEqual(["Elaria"]);
      // The inn isn't shared; the way to the world has no note for players.
      expect(seen.ways).toEqual([{ key: "world", kind: "SEA_ROUTE", travelMinutes: null, travelMode: "SHIP", danger: "HIGH", bidirectional: false, direction: "OUT", place: expect.objectContaining({ id: world.id }) }]);
      expect((await get(city.id, OTHER_PLAYER)).statusCode).toBe(404);

      const current = await getOk(city.id);

      expect((await update(current, { secretRevealed: true })).statusCode).toBe(200);
      expect((await getOk(city.id, PLAYER)).secretHtml).toBe("<p>Smugglers</p>\n");
    });

    it("get the same player view through the share", async () => {
      const { world, city } = await hierarchy();
      const created = await share(city.assetId);

      await share(world.assetId);

      const response = await session.injectAs(PLAYER, {
        method: "GET",
        url: `/api/v1/campaigns/${ID.campaign}/shares/${created.id}/content`,
      });

      expect(response.statusCode).toBe(200);
      expect(response.json().content).toMatchObject({ view: "PLAYER", name: "Grauhafen", parentId: world.id });

      const shares = await session.injectAs(GM, {
        method: "GET",
        url: `/api/v1/campaigns/${ID.campaign}/shares?assetId=${city.assetId}`,
      });

      expect(shares.json().data.map((item: { id: string }) => item.id)).toEqual([created.id]);
    });

    it("show editors the share's player view as its players see it", async () => {
      const { world, region, city, inn } = await hierarchy();
      const cityShare = await share(city.assetId);

      await share(world.assetId);
      // Only one player knows the region: the preview of a share to all shows what all of them see.
      await share(region.assetId, { audience: "SELECTED_PLAYERS", recipientMemberIds: [ID.playerMember] });

      const contentOf = async (as: TestActor, shareId: string) => {
        const response = await session.injectAs(as, {
          method: "GET",
          url: `/api/v1/campaigns/${ID.campaign}/shares/${shareId}/content`,
        });

        expect(response.statusCode).toBe(200);

        return response.json().content as LocationBody;
      };

      const preview = await contentOf(EDITOR, cityShare.id);

      expect(preview).toEqual(await contentOf(OTHER_PLAYER, cityShare.id));
      expect(preview).toMatchObject({ view: "PLAYER", parentId: world.id });
      expect(preview.path.map((place) => place.id)).toEqual([world.id]);
      expect((await contentOf(PLAYER, cityShare.id)).path.map((place) => place.id)).toEqual([world.id, region.id]);

      // A share to one player previews what that player sees.
      const innShare = await share(inn.assetId, {
        audience: "SELECTED_PLAYERS",
        recipientMemberIds: [ID.playerMember],
      });

      expect((await contentOf(GM, innShare.id)).path.map((place) => place.id)).toEqual([world.id, region.id, city.id]);
    });

    it("lose an archived place with its share", async () => {
      const { inn } = await hierarchy();

      await share(inn.assetId);
      expect(await list(PLAYER)).toHaveLength(1);
      expect((await archive(inn)).statusCode).toBe(200);
      expect(await list(PLAYER)).toEqual([]);
    });
  });
});
