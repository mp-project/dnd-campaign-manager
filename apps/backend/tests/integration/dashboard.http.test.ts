import { createDrizzleDb, createPgPool } from "#core/db/pool";
import { campaignMemberships, campaigns, mediaFiles, mediaVariants, rulesets, users } from "#core/db/schema";
import { buildTestApp, type TestActor } from "#test/helpers/buildTestApp";

const TEST_DB_URL =
  process.env.TEST_DATABASE_URL ?? "postgres://postgres:postgres@127.0.0.1:5321/dnd_campaign_manager_test";

const ID = {
  ruleset: "10000000-0000-4000-8000-0000000d2024",
  gm: "a0000000-0000-4000-8000-0000000d0001",
  player: "a0000000-0000-4000-8000-0000000d0002",
  other: "a0000000-0000-4000-8000-0000000d0003",
  campaign: "c0000000-0000-4000-8000-0000000d000a",
  second: "c0000000-0000-4000-8000-0000000d000b",
} as const;

const actor = (actorId: string): TestActor => ({ actorId, systemRole: "USER" });
const GM = actor(ID.gm);
const PLAYER = actor(ID.player);
const OTHER = actor(ID.other);
const DAY = 24 * 60 * 60 * 1000;
const inDays = (days: number) => new Date(Date.now() + days * DAY).toISOString();

type MySessions = {
  upcoming: Array<{ campaign: { id: string }; name: string; state: string; manages: boolean; isParticipant: boolean; ownResponse: string | null; answers: Record<string, number> }>;
  campaigns: Array<{ campaignId: string; nextStartsAt: string | null; lastPlayedAt: string | null }>;
};

describe("dashboard across campaigns", () => {
  const pool = createPgPool(TEST_DB_URL);
  const db = createDrizzleDb(pool);
  let session: ReturnType<typeof buildTestApp>;

  const get = async <T>(as: TestActor, url: string): Promise<T> => {
    const response = await session.injectAs(as, { method: "GET", url });

    expect(response.statusCode).toBe(200);
    return response.json() as T;
  };

  const plan = async (campaignId: string, name: string, startsAt: string) => {
    const response = await session.injectAs(GM, {
      method: "POST",
      url: `/api/v1/campaigns/${campaignId}/sessions`,
      payload: { name, startsAt, participantIds: [ID.player] },
    });

    expect(response.statusCode).toBe(201);
    return response.json() as { id: string; version: number; assetId: string };
  };

  beforeAll(async () => {
    session = buildTestApp();
    await session.app.ready();
  });

  beforeEach(async () => {
    await db.insert(rulesets).values({
      id: ID.ruleset,
      code: "DASHBOARD",
      name: "Ruleset",
      status: "ACTIVE",
      editionYear: 2024,
      sourceReference: {},
      licenseCode: "TEST",
    });
    await db.insert(users).values(
      [
        [ID.gm, "Lea"],
        [ID.player, "Jonas"],
        [ID.other, "Mia"],
      ].map(([id, displayName]) => ({
        id: id as string,
        email: `${id}@example.test`,
        displayName: displayName as string,
        systemRole: "USER" as const,
        status: "ACTIVE" as const,
        emailVerifiedAt: new Date(),
      })),
    );
    await db.insert(campaigns).values([
      { id: ID.campaign, ownerUserId: ID.gm, slug: "elaria", rulesetId: ID.ruleset, name: "Test Elaria", status: "ACTIVE", createdBy: ID.gm },
      // Owned by another account: the game master's Free plan keeps one active campaign.
      { id: ID.second, ownerUserId: ID.other, slug: "nord", rulesetId: ID.ruleset, name: "Test Nordwacht", status: "ACTIVE", createdBy: ID.other },
    ]);
    await db.insert(campaignMemberships).values([
      { campaignId: ID.campaign, userId: ID.gm, role: "EDITOR", createdBy: ID.gm },
      { campaignId: ID.campaign, userId: ID.player, role: "PLAYER", createdBy: ID.gm },
      { campaignId: ID.second, userId: ID.other, role: "EDITOR", createdBy: ID.other },
      { campaignId: ID.second, userId: ID.gm, role: "EDITOR", createdBy: ID.other },
      { campaignId: ID.second, userId: ID.player, role: "PLAYER", createdBy: ID.other },
    ]);
  });

  afterAll(async () => {
    await session.app.close();
    await pool.end();
  });

  it("names the first members on campaign cards, the game master first", async () => {
    const list = await get<{ data: Array<{ id: string; memberCount: number; members: Array<{ displayName: string; isOwner: boolean }> }> }>(
      PLAYER,
      "/api/v1/campaigns",
    );
    const second = list.data.find((campaign) => campaign.id === ID.second);

    expect(second?.memberCount).toBe(3);
    expect(second?.members).toEqual([
      { userId: ID.other, displayName: "Mia", isOwner: true },
      { userId: ID.player, displayName: "Jonas", isOwner: false },
      { userId: ID.gm, displayName: "Lea", isOwner: false },
    ]);
  });

  it("lists upcoming sessions across campaigns: drafts for the game master, invited ones for players", async () => {
    const draft = await plan(ID.campaign, "Test Entwurf", inDays(2));
    const later = await plan(ID.second, "Test Nordtor", inDays(5));
    await session.injectAs(GM, { method: "POST", url: `/api/v1/campaigns/${ID.second}/sessions/${later.id}/invite`, payload: { expectedVersion: later.version } });
    await session.injectAs(PLAYER, { method: "PUT", url: `/api/v1/campaigns/${ID.second}/sessions/${later.id}/response`, payload: { response: "YES" } });

    const forGm = await get<MySessions>(GM, "/api/v1/me/sessions");
    const forPlayer = await get<MySessions>(PLAYER, "/api/v1/me/sessions");
    const forOther = await get<MySessions>(OTHER, "/api/v1/me/sessions");

    expect(forGm.upcoming.map((entry) => [entry.name, entry.state, entry.manages])).toEqual([
      ["Test Entwurf", "DRAFT", true],
      ["Test Nordtor", "INVITED", true],
    ]);
    expect(forGm.upcoming[1]?.answers).toEqual({ yes: 1, maybe: 0, no: 0, open: 0 });
    expect(forPlayer.upcoming).toEqual([
      expect.objectContaining({ name: "Test Nordtor", isParticipant: true, ownResponse: "YES", manages: false }),
    ]);
    expect(forPlayer.campaigns.find((entry) => entry.campaignId === ID.campaign)?.nextStartsAt).toBeNull();
    // The other account leads the second campaign: it plans the session the player was invited to.
    expect(forOther.upcoming.map((entry) => [entry.name, entry.manages, entry.isParticipant])).toEqual([["Test Nordtor", true, false]]);
    expect(draft.id).toBeDefined();
  });

  it("names content the viewer changed lately and still reads", async () => {
    const created = await session.injectAs(GM, {
      method: "POST",
      url: `/api/v1/campaigns/${ID.campaign}/locations`,
      payload: { name: "Test Silberhafen", type: "CITY" },
    });

    expect(created.statusCode).toBe(201);
    const recent = await get<{ data: Array<{ name: string; assetType: string; campaign: { id: string } }> }>(GM, "/api/v1/me/recent-content");

    expect(recent.data).toEqual([expect.objectContaining({ name: "Test Silberhafen", assetType: "LOCATION", campaign: expect.objectContaining({ id: ID.campaign }) })]);
    expect((await get<{ data: unknown[] }>(PLAYER, "/api/v1/me/recent-content")).data).toEqual([]);
  });

  it("lets the game master choose a picture every member sees as its variant", async () => {
    const image = (campaignId: string) => ({
      campaignId,
      scope: "CAMPAIGN" as const,
      storageKey: `media/${campaignId}/bild.png`,
      originalName: "bild.png",
      mimeType: "image/png",
      sizeBytes: 4,
      sha256: "c".repeat(64),
      status: "READY" as const,
      uploadedBy: ID.gm,
    });
    const [foreign] = await db.insert(mediaFiles).values(image(ID.second)).returning({ id: mediaFiles.id });
    const [file] = await db
      .insert(mediaFiles)
      .values({
        campaignId: ID.campaign,
        scope: "CAMPAIGN",
        storageKey: `media/${ID.campaign}/bild.png`,
        originalName: "bild.png",
        mimeType: "image/png",
        sizeBytes: 4,
        sha256: "c".repeat(64),
        status: "READY",
        uploadedBy: ID.gm,
      })
      .returning({ id: mediaFiles.id });
    const put = (as: TestActor, mediaId: string | null, campaignId: string = ID.campaign) =>
      session.injectAs(as, { method: "PUT", url: `/api/v1/campaigns/${campaignId}/picture`, payload: { mediaId } });

    expect((await put(PLAYER, file!.id)).statusCode).toBe(403);
    expect((await put(GM, foreign!.id)).statusCode).toBe(404);
    expect((await put(GM, foreign!.id, ID.second)).statusCode).toBe(403);
    expect((await put(GM, file!.id)).statusCode).toBe(204);

    // No variant yet: the game master knows the choice, nobody gets a link.
    expect(await get(GM, `/api/v1/campaigns/${ID.campaign}/picture`)).toEqual({ mediaId: file!.id, link: null });
    expect(await get(PLAYER, `/api/v1/campaigns/${ID.campaign}/picture`)).toEqual({ mediaId: null, link: null });

    await db.insert(mediaVariants).values({
      mediaId: file!.id,
      kind: "DISPLAY",
      storageKey: `media/${ID.campaign}/bild-display.webp`,
      mimeType: "image/webp",
      status: "READY",
    });
    const mine = await get<{ data: Array<{ campaignId: string; link: { mediaId: string; mimeType: string } }> }>(PLAYER, "/api/v1/me/campaign-pictures");

    expect(mine.data).toEqual([{ campaignId: ID.campaign, link: expect.objectContaining({ mediaId: file!.id, mimeType: "image/webp" }) }]);
    expect((await put(GM, null)).statusCode).toBe(204);
    expect((await get<{ data: unknown[] }>(PLAYER, "/api/v1/me/campaign-pictures")).data).toEqual([]);
  });
});
