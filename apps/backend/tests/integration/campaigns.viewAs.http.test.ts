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
  outsider: "a0000000-0000-4000-8000-000000000005",
  campaign: "c0000000-0000-4000-8000-00000000000a",
} as const;

const actor = (actorId: string): TestActor => ({ actorId, systemRole: "USER" });

const GM = actor(ID.gm);
const EDITOR = actor(ID.editor);
const PLAYER = actor(ID.player);

type Note = { id: string; name: string; view: string; gmNotes?: string | null };

describe("seeing a campaign as a player", () => {
  const pool = createPgPool(TEST_DB_URL);
  const db = createDrizzleDb(pool);
  let session: ReturnType<typeof buildTestApp>;

  const notesUrl = `/api/v1/campaigns/${ID.campaign}/notes`;

  const create = async (as: TestActor, payload: Record<string, unknown>) => {
    const response = await session.injectAs(as, {
      method: "POST",
      url: notesUrl,
      payload: { category: "LORE", content: "Text", ...payload },
    });

    expect(response.statusCode).toBe(201);
    return response.json() as Note;
  };

  const listAs = (as: TestActor, viewAs?: string) =>
    session.injectAs(as, { method: "GET", url: notesUrl, headers: viewAs ? { "x-view-as": viewAs } : {} });

  const namesAs = async (as: TestActor, viewAs?: string) => {
    const response = await listAs(as, viewAs);

    expect(response.statusCode).toBe(200);
    return (response.json() as { data: Note[] }).data.map((note) => note.name).sort();
  };

  beforeAll(async () => {
    session = buildTestApp();
    await session.app.ready();
  });

  beforeEach(async () => {
    await db.insert(rulesets).values({
      id: ID.ruleset,
      code: "VIEW_AS",
      name: "Ruleset",
      status: "ACTIVE",
      editionYear: 2024,
      sourceReference: {},
      licenseCode: "TEST",
    });
    await db.insert(users).values(
      Object.values(ID)
        .filter((id) => id.startsWith("a"))
        .map((id) => ({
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
      { campaignId: ID.campaign, userId: ID.otherPlayer, role: "PLAYER", createdBy: ID.gm },
    ]);
  });

  afterAll(async () => {
    await session.app.close();
    await pool.end();
  });

  it("answers as the player named, in the player view and without what the game master keeps", async () => {
    await create(GM, { name: "Plot", visibility: "GM_ONLY" });
    await create(GM, { name: "Handout", visibility: "ALL", gmNotes: "Forged" });
    await create(GM, { name: "Clue", visibility: "SELECTED", visibleTo: [ID.player] });

    expect(await namesAs(GM, ID.player)).toEqual(["Clue", "Handout"]);
    expect(await namesAs(EDITOR, ID.otherPlayer)).toEqual(["Handout"]);
    expect(await namesAs(GM, "players")).toEqual(["Handout"]);

    const handout = ((await listAs(GM, "players")).json() as { data: Note[] }).data[0];

    expect(handout).toMatchObject({ view: "PLAYER" });
    expect(handout).not.toHaveProperty("gmNotes");
  });

  it("never shows the player's private notes to the one looking", async () => {
    await create(PLAYER, { name: "Secret plans" });
    await create(GM, { name: "Handout", visibility: "ALL" });

    expect(await namesAs(PLAYER)).toEqual(["Handout", "Secret plans"]);
    expect(await namesAs(GM, ID.player)).toEqual(["Handout"]);
  });

  it("is only for those who lead the campaign, only for reading and only as one of its players", async () => {
    expect((await listAs(PLAYER, ID.otherPlayer)).json()).toMatchObject({ error: { details: { reason: "viewAsNotAllowed" } } });
    expect((await listAs(actor(ID.outsider), ID.player)).statusCode).toBe(404);
    expect((await listAs(GM, ID.editor)).statusCode).toBe(404);
    expect((await listAs(GM, ID.outsider)).statusCode).toBe(404);

    const write = await session.injectAs(GM, {
      method: "POST",
      url: notesUrl,
      headers: { "x-view-as": ID.player },
      payload: { name: "Sneaky", category: "LORE", content: "Text" },
    });

    expect(write.statusCode).toBe(403);
    expect(write.json()).toMatchObject({ error: { details: { reason: "viewAsReadOnly" } } });
    expect(await namesAs(GM)).toEqual([]);
  });

  it("reads the campaign itself as a player, also as every player at once", async () => {
    const campaignAs = async (viewAs: string) => {
      const response = await session.injectAs(GM, { method: "GET", url: `/api/v1/campaigns/${ID.campaign}`, headers: { "x-view-as": viewAs } });

      expect(response.statusCode).toBe(200);
      return response.json() as { role: string; effectivePermissions: string[] };
    };

    for (const viewAs of [ID.player, "players"]) {
      const campaign = await campaignAs(viewAs);

      expect(campaign.role).toBe("PLAYER");
      expect(campaign.effectivePermissions).toContain("gameTable.readBoard");
      expect(campaign.effectivePermissions).not.toContain("gameTable.run");

      const members = await session.injectAs(GM, { method: "GET", url: `/api/v1/campaigns/${ID.campaign}/members`, headers: { "x-view-as": viewAs } });
      expect(members.statusCode).toBe(200);
    }
  });

  it("ignores a header that names nobody", async () => {
    await create(GM, { name: "Plot", visibility: "GM_ONLY" });

    expect(await namesAs(GM, "someone")).toEqual(["Plot"]);
  });
});
