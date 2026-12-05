import { createDrizzleDb, createPgPool } from "#core/db/pool";
import { assetRulesets, assets, assetTags, campaignMemberships, campaigns, rulesets, tags, users } from "#core/db/schema";
import { buildTestApp, type TestActor } from "#test/helpers/buildTestApp";

const TEST_DB_URL =
  process.env.TEST_DATABASE_URL ??
  "postgres://postgres:postgres@127.0.0.1:5321/dnd_campaign_manager_test";

const ID = {
  ruleset: "10000000-0000-4000-8000-000000006001",
  otherRuleset: "10000000-0000-4000-8000-000000006002",
  gm: "a0000000-0000-4000-8000-000000006001",
  player: "a0000000-0000-4000-8000-000000006002",
  outsider: "a0000000-0000-4000-8000-000000006003",
  campaign: "c0000000-0000-4000-8000-000000006001",
  merchant: "d0000000-0000-4000-8000-000000006001",
  secret: "d0000000-0000-4000-8000-000000006002",
  archived: "d0000000-0000-4000-8000-000000006003",
  percent: "d0000000-0000-4000-8000-000000006004",
  fireball: "d0000000-0000-4000-8000-000000006005",
  firewall: "d0000000-0000-4000-8000-000000006006",
  unreleased: "d0000000-0000-4000-8000-000000006007",
  oldRule: "d0000000-0000-4000-8000-000000006008",
  tag: "f0000000-0000-4000-8000-000000006001",
  unknown: "d0000000-0000-4000-8000-000000006099",
} as const;

const as = (actorId: string): TestActor => ({ actorId, systemRole: "USER" });
const GM = as(ID.gm);
const PLAYER = as(ID.player);
const OUTSIDER = as(ID.outsider);

type Hit = { id: string; name: string; matched: string };

describe("search over HTTP", () => {
  const pool = createPgPool(TEST_DB_URL);
  const db = createDrizzleDb(pool);
  const { app, injectAs } = buildTestApp();

  const search = (actor: TestActor, query: string) =>
    injectAs(actor, { method: "GET", url: `/api/v1/campaigns/${ID.campaign}/search?${query}` });
  const hits = async (actor: TestActor, query: string): Promise<Hit[]> => (await search(actor, query)).json().items;
  const names = async (actor: TestActor, query: string) => (await hits(actor, query)).map((hit) => hit.name);

  beforeAll(async () => {
    await app.ready();
  });

  beforeEach(async () => {
    await db.insert(rulesets).values(
      [ID.ruleset, ID.otherRuleset].map((id, index) => ({
        id,
        code: `DND_IT_SEARCH_${index}`,
        name: `Ruleset ${index}`,
        description: null,
        status: "ACTIVE" as const,
        editionYear: 2024,
        sourceReference: {},
        licenseCode: "TEST",
        attribution: null,
      })),
    );
    await db.insert(users).values(
      [ID.gm, ID.player, ID.outsider].map((id, index) => ({
        id,
        email: `${id}@example.test`,
        displayName: ["Mira Falkenstein", "Jonas Weber", "Jörg Fremd"][index]!,
        userTag: `search${index}#00600${index}`,
        status: "ACTIVE" as const,
        emailVerifiedAt: new Date(),
      })),
    );
    await db.insert(campaigns).values({
      id: ID.campaign,
      ownerUserId: ID.gm,
      rulesetId: ID.ruleset,
      name: "Grauhafen",
      slug: "grauhafen",
      status: "ACTIVE",
      createdBy: ID.gm,
    });
    await db.insert(campaignMemberships).values([
      { campaignId: ID.campaign, userId: ID.gm, role: "EDITOR", createdBy: ID.gm },
      { campaignId: ID.campaign, userId: ID.player, role: "PLAYER", createdBy: ID.gm },
    ]);
    const own = (id: string, title: string, status: "ACTIVE" | "DRAFT" | "ARCHIVED", summary: string | null = null) => ({
      id,
      assetType: "NOTE" as const,
      title,
      slug: id,
      summary,
      status,
      scope: "CAMPAIGN" as const,
      origin: "CUSTOM" as const,
      campaignId: ID.campaign,
    });
    const global = (id: string, title: string, policy: "NEUTRAL" | "RESTRICTED") => ({
      id,
      assetType: "SPELL" as const,
      title,
      slug: id,
      status: "ACTIVE" as const,
      scope: "SYSTEM" as const,
      origin: "DEFAULT" as const,
      campaignId: null,
      rulesetPolicy: policy,
    });
    await db.insert(assets).values([
      own(ID.merchant, "Händler Borun", "ACTIVE", "Verkauft Tränke am Markt"),
      own(ID.secret, "Geheimer Plan", "DRAFT"),
      own(ID.archived, "Alte Spur", "ARCHIVED"),
      own(ID.percent, "100% Erfolg", "ACTIVE"),
      global(ID.fireball, "Feuerball", "NEUTRAL"),
      global(ID.firewall, "Feuerwand", "RESTRICTED"),
      { ...own(ID.unreleased, "Klinge der Wacht", "ACTIVE"), assetType: "ITEM" as const },
      { ...global(ID.oldRule, "Alter Bannspruch", "NEUTRAL"), status: "ARCHIVED" as const },
    ]);
    await db.insert(assetRulesets).values({ assetId: ID.firewall, rulesetId: ID.otherRuleset });
    await db.insert(tags).values({ id: ID.tag, campaignId: ID.campaign, name: "Hafenviertel", normalizedName: "hafenviertel", createdBy: ID.gm });
    await db.insert(assetTags).values({ campaignId: ID.campaign, assetId: ID.merchant, tagId: ID.tag, createdBy: ID.gm });
  });

  afterAll(async () => {
    await app.close();
    await pool.end();
  });

  it("finds names regardless of case and accents, and tolerates a typo", async () => {
    expect(await hits(GM, "q=handler")).toEqual([expect.objectContaining({ id: ID.merchant, matched: "name" })]);
    expect(await names(GM, "q=Feuerbal")).toEqual(["Feuerball"]);
  });

  it("finds by tag and by summary, names first", async () => {
    expect(await hits(GM, "q=hafenv")).toEqual([expect.objectContaining({ id: ID.merchant, matched: "tag" })]);
    expect(await hits(GM, "q=tranke")).toEqual([expect.objectContaining({ id: ID.merchant, matched: "summary" })]);
  });

  it("gives the game master drafts but no archived content, and global content only of the ruleset", async () => {
    expect(await names(GM, "q=geheim")).toEqual(["Geheimer Plan"]);
    expect(await names(GM, "q=alte spur")).toEqual([]);
    expect(await names(GM, "q=feuer")).toEqual(["Feuerball"]);
  });

  it("finds for a player only what the player may read, and nothing for strangers", async () => {
    expect(await names(PLAYER, "q=feuer")).toEqual(["Feuerball"]);
    expect(await names(PLAYER, "q=handler")).toEqual([]);
    expect(await names(PLAYER, "q=geheim")).toEqual([]);
    expect((await search(OUTSIDER, "q=feuer")).statusCode).toBe(404);
  });

  it("treats % and _ as plain characters", async () => {
    expect(await names(GM, "q=100%25")).toEqual(["100% Erfolg"]);
    expect(await names(GM, "q=%25%25")).toEqual([]);
    expect(await names(GM, "q=__")).toEqual([]);
  });

  it("searches one character only within types, and refuses it otherwise", async () => {
    const narrowed = await search(GM, "q=f&types=SPELL");
    expect(narrowed.json()).toEqual({ items: [expect.objectContaining({ name: "Feuerball" })] });
    // Repeated, as the frontend's client sends lists.
    expect(await names(GM, "q=feuer&types=SPELL&types=NOTE")).toEqual(["Feuerball"]);
    expect((await search(GM, "q=f")).statusCode).toBe(400);
    expect((await search(GM, "q=feuer&types=NOPE")).statusCode).toBe(400);
  });

  it("finds own campaigns by name or member and says which, but nothing of others", async () => {
    const list = async (actor: TestActor, search: string) =>
      (await injectAs(actor, { method: "GET", url: `/api/v1/campaigns?search=${encodeURIComponent(search)}` })).json().data;

    expect(await list(PLAYER, "grauhafen")).toEqual([
      expect.objectContaining({ id: ID.campaign, searchMatch: { field: "name", member: null } }),
    ]);
    expect(await list(PLAYER, "falkenst")).toEqual([
      expect.objectContaining({
        id: ID.campaign,
        searchMatch: { field: "member", member: { displayName: "Mira Falkenstein", userTag: "search0#006000", isOwner: true } },
      }),
    ]);
    expect(await list(GM, "jonas")).toEqual([expect.objectContaining({ searchMatch: expect.objectContaining({ field: "member" }) })]);
    expect(await list(OUTSIDER, "mira")).toEqual([]);
    expect(await list(GM, "%")).toEqual([]);
  });

  it("searches everywhere: own campaigns and the people of shared campaigns, not oneself", async () => {
    const everywhere = async (actor: TestActor, q: string) =>
      (await injectAs(actor, { method: "GET", url: `/api/v1/search?q=${encodeURIComponent(q)}` })).json();

    const forPlayer = await everywhere(PLAYER, "mira");
    expect(forPlayer.campaigns.map((campaign: { id: string }) => campaign.id)).toEqual([ID.campaign]);
    expect(forPlayer.people).toEqual([
      {
        userId: ID.gm,
        displayName: "Mira Falkenstein",
        userTag: "search0#006000",
        campaigns: [{ id: ID.campaign, name: "Grauhafen", slug: "grauhafen", role: "OWNER" }],
      },
    ]);
    // Accents don't matter; the account itself and strangers are never found.
    expect((await everywhere(GM, "jorg")).people).toEqual([]);
    expect((await everywhere(GM, "mira")).people).toEqual([]);
    expect((await everywhere(GM, "weber")).people.map((person: { userId: string }) => person.userId)).toEqual([ID.player]);
    expect(await everywhere(OUTSIDER, "jonas")).toEqual({ campaigns: [], people: [] });
    expect((await injectAs(GM, { method: "GET", url: "/api/v1/search?q=m" })).statusCode).toBe(400);
  });

  it("finds nobody the account no longer plays with, nor locked accounts", async () => {
    const [archivedCampaign, leftCampaign] = ["c0000000-0000-4000-8000-000000006002", "c0000000-0000-4000-8000-000000006003"];
    const [bert, clara, dora] = ["a0000000-0000-4000-8000-000000006004", "a0000000-0000-4000-8000-000000006005", "a0000000-0000-4000-8000-000000006006"];
    await db.insert(users).values(
      [
        { id: bert, displayName: "Bert Archiv", status: "ACTIVE" as const },
        { id: clara, displayName: "Clara Verlassen", status: "ACTIVE" as const },
        { id: dora, displayName: "Dora Gesperrt", status: "DISABLED" as const },
      ].map((user, index) => ({ ...user, email: `${user.id}@example.test`, userTag: `extra${index}#00601${index}`, emailVerifiedAt: new Date() })),
    );
    await db.insert(campaigns).values([
      { id: archivedCampaign, ownerUserId: bert, rulesetId: ID.ruleset, name: "Alte Runde", slug: "alte-runde", status: "ACTIVE" as const, archivedAt: new Date(), createdBy: bert },
      { id: leftCampaign, ownerUserId: clara, rulesetId: ID.ruleset, name: "Verlassene Runde", slug: "verlassene-runde", status: "ACTIVE" as const, createdBy: clara },
    ]);
    await db.insert(campaignMemberships).values([
      { campaignId: archivedCampaign, userId: bert, role: "EDITOR", createdBy: bert },
      { campaignId: archivedCampaign, userId: ID.player, role: "PLAYER", createdBy: bert },
      { campaignId: leftCampaign, userId: clara, role: "EDITOR", createdBy: clara },
      { campaignId: leftCampaign, userId: ID.player, role: "PLAYER", status: "REVOKED", revokedAt: new Date(), revokedBy: clara, createdBy: clara },
      { campaignId: ID.campaign, userId: dora, role: "PLAYER", createdBy: ID.gm },
    ]);
    const everywhere = async (q: string) =>
      (await injectAs(PLAYER, { method: "GET", url: `/api/v1/search?q=${encodeURIComponent(q)}` })).json();

    for (const q of ["bert", "clara", "dora"]) {
      expect(await everywhere(q)).toEqual({ campaigns: [], people: [] });
    }
    // The game master's campaign isn't found through the locked member either.
    const list = (await injectAs(GM, { method: "GET", url: "/api/v1/campaigns?search=dora" })).json().data;
    expect(list).toEqual([]);
  });

  it("looks up names of readable content, the rest with the reason the viewer may know", async () => {
    const lookup = (actor: TestActor, ids: string[]) =>
      injectAs(actor, { method: "POST", url: `/api/v1/campaigns/${ID.campaign}/assets/lookup`, payload: { ids } });
    const ids = [ID.merchant, ID.secret, ID.archived, ID.fireball, ID.firewall, ID.unknown, ID.unreleased, ID.oldRule];
    const reasons = (body: { unavailable: { id: string; reason: string }[] }) =>
      Object.fromEntries(body.unavailable.map((entry) => [entry.id, entry.reason]));

    const forGm = (await lookup(GM, ids)).json();
    expect(forGm.items.map((item: { id: string }) => item.id).sort()).toEqual(
      [ID.merchant, ID.secret, ID.archived, ID.fireball, ID.unreleased, ID.oldRule].sort(),
    );
    // The full view reads archived content; it comes with its status.
    expect(forGm.items.find((item: { id: string }) => item.id === ID.oldRule).status).toBe("ARCHIVED");
    expect(reasons(forGm)).toEqual({ [ID.firewall]: "UNAVAILABLE", [ID.unknown]: "UNAVAILABLE" });
    expect(forGm.unavailable[0]).toEqual({ id: expect.any(String), available: false, reason: expect.any(String) });

    const forPlayer = (await lookup(PLAYER, ids)).json();
    expect(forPlayer.items).toEqual([
      { id: ID.fireball, assetType: "SPELL", name: "Feuerball", summary: null, status: "ACTIVE", facet: null },
    ]);
    // Notes nobody shared and the archived one were never theirs to know: as unknown as a gone id.
    expect(reasons(forPlayer)).toEqual({
      [ID.merchant]: "UNAVAILABLE",
      [ID.secret]: "UNAVAILABLE",
      [ID.archived]: "UNAVAILABLE",
      [ID.firewall]: "UNAVAILABLE",
      [ID.unknown]: "UNAVAILABLE",
      [ID.unreleased]: "NOT_RELEASED",
      [ID.oldRule]: "ARCHIVED",
    });
    expect((await lookup(OUTSIDER, ids)).statusCode).toBe(404);
  });
});
