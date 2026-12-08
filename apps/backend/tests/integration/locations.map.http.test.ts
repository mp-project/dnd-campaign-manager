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

type Place = { id: string; assetId: string; assetVersion: number; name: string };
type Position = { locationId: string; view: string; x: number; y: number; version: number };
type Positions = { data: Position[]; removed: { locationId: string; version: number }[] };
type Marker = {
  view: "FULL" | "PLAYER";
  id: string;
  number: number;
  label: string;
  targetAssetId: string | null;
  gmNote?: string | null;
  visibility?: string;
  version: number;
};

describe("location maps", () => {
  const pool = createPgPool(TEST_DB_URL);
  const db = createDrizzleDb(pool);
  let session: ReturnType<typeof buildTestApp>;

  const url = (campaignId: string = ID.campaign) => `/api/v1/campaigns/${campaignId}/locations`;

  const createOk = async (payload: Record<string, unknown>, campaignId?: string) => {
    const response = await session.injectAs(campaignId === ID.foreignCampaign ? actor(ID.foreignGm) : GM, {
      method: "POST",
      url: url(campaignId),
      payload,
    });

    expect(response.statusCode).toBe(201);

    return response.json() as Place;
  };

  const share = async (assetId: string) => {
    const response = await session.injectAs(GM, {
      method: "POST",
      url: `/api/v1/campaigns/${ID.campaign}/shares`,
      payload: { assetId, audience: "ALL_PLAYERS" },
    });

    expect(response.statusCode).toBe(201);
  };

  const positions = async (view: "ATLAS" | "BOARD", as: TestActor = GM) => {
    const response = await session.injectAs(as, { method: "GET", url: `${url()}/positions?view=${view}` });

    expect(response.statusCode).toBe(200);

    return response.json() as Positions;
  };

  const save = (payload: Record<string, unknown>, as: TestActor = GM) =>
    session.injectAs(as, { method: "PUT", url: `${url()}/positions`, payload });

  const markersUrl = (place: Place) => `${url()}/${place.id}/markers`;

  const markers = async (place: Place, as: TestActor = GM) => {
    const response = await session.injectAs(as, { method: "GET", url: markersUrl(place) });

    expect(response.statusCode).toBe(200);

    return (response.json() as { data: Marker[] }).data;
  };

  const mark = (place: Place, payload: Record<string, unknown>, as: TestActor = GM) =>
    session.injectAs(as, { method: "POST", url: markersUrl(place), payload: { x: 0.5, y: 0.5, ...payload } });

  const markOk = async (place: Place, payload: Record<string, unknown>) => {
    const response = await mark(place, payload);

    expect(response.statusCode).toBe(201);

    return response.json() as Marker;
  };

  /** A world with two regions. */
  const world = async () => {
    const elaria = await createOk({ name: "Elaria", type: "WORLD" });
    const north = await createOk({ name: "Nordmark", type: "REGION", parentId: elaria.id });
    const south = await createOk({ name: "Südland", type: "REGION", parentId: elaria.id });

    return { elaria, north, south };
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

  describe("positions", () => {
    it("puts places on a view, moves them and takes them off again", async () => {
      const { north, south } = await world();

      const placed = await save({
        view: "ATLAS",
        positions: [
          { locationId: north.id, position: { x: 0.2, y: 0.3 }, expectedVersion: null },
          { locationId: south.id, position: { x: 0.6, y: 0.8 }, expectedVersion: null },
        ],
      });

      expect(placed.statusCode).toBe(200);
      expect((await positions("ATLAS")).data.map((item) => [item.locationId, item.x, item.y, item.version])).toEqual(
        [
          [north.id, 0.2, 0.3, 1],
          [south.id, 0.6, 0.8, 1],
        ].sort((a, b) => String(a[0]).localeCompare(String(b[0]))),
      );
      // Each view keeps its own positions.
      expect((await positions("BOARD")).data).toEqual([]);

      const moved = await save({
        view: "ATLAS",
        positions: [
          { locationId: north.id, position: { x: 0.25, y: 0.35 }, expectedVersion: 1 },
          { locationId: south.id, position: null, expectedVersion: 1 },
        ],
      });

      expect(moved.statusCode).toBe(200);
      const after = await positions("ATLAS");

      expect(after.data).toEqual([expect.objectContaining({ locationId: north.id, x: 0.25, y: 0.35, version: 2 })]);
      // Taken off the view, with the version to put it back.
      expect(after.removed).toEqual([{ locationId: south.id, version: 2 }]);

      const back = await save({
        view: "ATLAS",
        positions: [{ locationId: south.id, position: { x: 0.1, y: 0.1 }, expectedVersion: 2 }],
      });

      expect(back.statusCode).toBe(200);
      expect((await positions("ATLAS")).data).toHaveLength(2);
    });

    it("says whether a batch can be undone, also for rows outside the history asked for", async () => {
      const { north, south } = await world();
      const actionsOf = async (place: Place) => {
        const response = await session.injectAs(GM, {
          method: "GET",
          url: `/api/v1/history/asset/${place.assetId}?includeChildren=true`,
        });

        expect(response.statusCode).toBe(200);

        return (response.json() as { data: { actionId: string; entityType: string; actionRevertible: boolean }[] }).data.filter(
          (item) => item.entityType === "locationPosition",
        );
      };
      const revert = (actionId: string) =>
        session.injectAs(GM, { method: "POST", url: `/api/v1/history/actions/${actionId}/revert`, payload: {} });

      await save({ view: "ATLAS", positions: [{ locationId: north.id, position: { x: 0.2, y: 0.2 }, expectedVersion: null }] });
      // One batch: the north moves, the south is put on the view for the first time.
      await save({
        view: "ATLAS",
        positions: [
          { locationId: north.id, position: { x: 0.4, y: 0.4 }, expectedVersion: 1 },
          { locationId: south.id, position: { x: 0.6, y: 0.6 }, expectedVersion: null },
        ],
      });

      const [mixed] = await actionsOf(north);

      expect(mixed).toMatchObject({ actionRevertible: false });
      expect((await revert(mixed?.actionId ?? "")).statusCode).toBe(409);

      // A batch that only moves can be undone.
      await save({ view: "ATLAS", positions: [{ locationId: north.id, position: { x: 0.5, y: 0.5 }, expectedVersion: 2 }] });

      const [moved] = await actionsOf(north);

      expect(moved).toMatchObject({ actionRevertible: true });
      expect((await revert(moved?.actionId ?? "")).statusCode).toBe(200);
    });

    it("refuses a position somebody else changed meanwhile, for the whole batch", async () => {
      const { north, south } = await world();

      await save({ view: "ATLAS", positions: [{ locationId: north.id, position: { x: 0.2, y: 0.2 }, expectedVersion: null }] });
      await save({ view: "ATLAS", positions: [{ locationId: north.id, position: { x: 0.4, y: 0.4 }, expectedVersion: 1 }] }, EDITOR);

      const stale = await save({
        view: "ATLAS",
        positions: [
          { locationId: south.id, position: { x: 0.5, y: 0.5 }, expectedVersion: null },
          { locationId: north.id, position: { x: 0.9, y: 0.9 }, expectedVersion: 1 },
        ],
      });

      expect(stale.statusCode).toBe(412);
      // Nothing of the batch was written.
      expect((await positions("ATLAS")).data).toEqual([expect.objectContaining({ locationId: north.id, x: 0.4 })]);

      // Putting a place on the view that somebody else put there meanwhile is a conflict too.
      const twice = await save({ view: "ATLAS", positions: [{ locationId: north.id, position: { x: 0.1, y: 0.1 }, expectedVersion: null }] });

      expect(twice.statusCode).toBe(412);
    });

    it("refuses places of other campaigns, archived places, values outside the picture and players", async () => {
      const { north } = await world();
      const foreign = await createOk({ name: "Fremd", type: "WORLD" }, ID.foreignCampaign);

      expect(
        (await save({ view: "BOARD", positions: [{ locationId: foreign.id, position: { x: 0.5, y: 0.5 }, expectedVersion: null }] })).statusCode,
      ).toBe(404);
      expect(
        (await save({ view: "BOARD", positions: [{ locationId: north.id, position: { x: 1.5, y: 0.5 }, expectedVersion: null }] })).statusCode,
      ).toBe(400);
      expect(
        (await save({ view: "BOARD", positions: [{ locationId: north.id, position: { x: 0.5, y: 0.5 }, expectedVersion: null }] }, PLAYER)).statusCode,
      ).toBe(403);

      const archived = await session.injectAs(GM, {
        method: "DELETE",
        url: `${url()}/${north.id}?expectedAssetVersion=${north.assetVersion}`,
      });

      expect(archived.statusCode).toBe(200);
      expect(
        (await save({ view: "BOARD", positions: [{ locationId: north.id, position: { x: 0.5, y: 0.5 }, expectedVersion: null }] })).statusCode,
      ).toBe(409);
    });

    it("shows players only the positions of places they read", async () => {
      const { elaria, north, south } = await world();

      await save({
        view: "ATLAS",
        positions: [
          { locationId: north.id, position: { x: 0.2, y: 0.2 }, expectedVersion: null },
          { locationId: south.id, position: { x: 0.7, y: 0.7 }, expectedVersion: null },
        ],
      });
      await share(elaria.assetId);
      await share(north.assetId);

      expect((await positions("ATLAS", PLAYER)).data.map((item) => item.locationId)).toEqual([north.id]);
    });

    it("leaves out positions on the map of a place players don't read", async () => {
      const { elaria, north } = await world();
      const harbour = await createOk({ name: "Grauhafen", type: "CITY", parentId: north.id });

      await save({
        view: "ATLAS",
        positions: [
          { locationId: north.id, position: { x: 0.2, y: 0.2 }, expectedVersion: null },
          { locationId: harbour.id, position: { x: 0.4, y: 0.6 }, expectedVersion: null },
        ],
      });
      // The city hangs below the world for players, but its position is on the hidden region's map.
      await share(elaria.assetId);
      await share(harbour.assetId);

      expect((await positions("ATLAS", PLAYER)).data).toEqual([]);

      await share(north.assetId);

      expect((await positions("ATLAS", PLAYER)).data.map((item) => item.locationId).sort()).toEqual([north.id, harbour.id].sort());
    });
  });

  describe("markers", () => {
    it("numbers markers and never hands a number out twice", async () => {
      const { elaria } = await world();

      const first = await markOk(elaria, { label: "Tür" });
      const second = await markOk(elaria, { label: "Truhe", gmNote: "Falle", visibility: "WITH_LOCATION" });

      expect([first.number, second.number]).toEqual([1, 2]);
      expect(second).toMatchObject({ view: "FULL", gmNote: "Falle", visibility: "WITH_LOCATION", showLabel: false });

      const removed = await session.injectAs(GM, {
        method: "DELETE",
        url: `${markersUrl(elaria)}/${second.id}?expectedVersion=${second.version}`,
      });

      expect(removed.statusCode).toBe(204);
      expect((await markOk(elaria, { label: "Kamin" })).number).toBe(3);
      expect((await markers(elaria)).map((marker) => [marker.number, marker.label])).toEqual([
        [1, "Tür"],
        [3, "Kamin"],
      ]);
    });

    it("changes a marker and refuses a stale removal", async () => {
      const { elaria } = await world();
      const marker = await markOk(elaria, { label: "Tür" });

      const changed = await session.injectAs(EDITOR, {
        method: "PATCH",
        url: `${markersUrl(elaria)}/${marker.id}`,
        payload: { x: 0.9, y: 0.1, showLabel: true, expectedVersion: marker.version },
      });

      expect(changed.statusCode).toBe(200);
      expect(changed.json()).toMatchObject({ x: 0.9, y: 0.1, showLabel: true, label: "Tür", version: 2 });

      const stale = await session.injectAs(GM, {
        method: "DELETE",
        url: `${markersUrl(elaria)}/${marker.id}?expectedVersion=${marker.version}`,
      });

      expect(stale.statusCode).toBe(412);
    });

    it("names only content the writer reads, of the campaign", async () => {
      const { elaria, north } = await world();
      const foreign = await createOk({ name: "Fremd", type: "WORLD" }, ID.foreignCampaign);

      expect((await mark(elaria, { label: "Fremd", targetAssetId: foreign.assetId })).statusCode).toBe(404);
      expect((await mark(elaria, { label: "Weg", targetAssetId: north.assetId })).statusCode).toBe(201);
      expect((await mark(elaria, { label: "Spieler" }, PLAYER)).statusCode).toBe(403);
    });

    it("shows players only markers shown with a place they read, without notes and unread content", async () => {
      const { elaria, north, south } = await world();

      await markOk(elaria, { label: "Geheim" });
      await markOk(elaria, { label: "Nordweg", targetAssetId: north.assetId, gmNote: "Hinterhalt", visibility: "WITH_LOCATION" });
      await markOk(elaria, { label: "Südweg", targetAssetId: south.assetId, visibility: "WITH_LOCATION" });

      // Not shared yet: the place is unknown to players.
      expect((await session.injectAs(PLAYER, { method: "GET", url: markersUrl(elaria) })).statusCode).toBe(404);

      await share(elaria.assetId);
      await share(north.assetId);

      const seen = await markers(elaria, PLAYER);

      expect(seen.map((marker) => [marker.label, marker.targetAssetId])).toEqual([
        ["Nordweg", north.assetId],
        ["Südweg", null],
      ]);
      expect(seen[0]).not.toHaveProperty("gmNote");
      expect(seen[0]).not.toHaveProperty("visibility");
    });
  });
});
