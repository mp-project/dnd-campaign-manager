import { createDrizzleDb, createPgPool } from "#core/db/pool";
import { campaignMemberships, campaigns, eventOutbox, rulesets, users } from "#core/db/schema";
import type { DomainEvent } from "#core/events/DomainEvent";
import type { PushMessage } from "#core/push/index";
import { toShortId } from "#core/text/shortId";
import { appContainerOf } from "#src/app";
import { buildTestApp, type TestActor } from "#test/helpers/buildTestApp";

const TEST_DB_URL =
  process.env.TEST_DATABASE_URL ?? "postgres://postgres:postgres@127.0.0.1:5321/dnd_campaign_manager_test";

const ID = {
  ruleset: "10000000-0000-4000-8000-000000002024",
  gm: "a0000000-0000-4000-8000-000000000001",
  player: "a0000000-0000-4000-8000-000000000002",
  editor: "a0000000-0000-4000-8000-000000000004",
  campaign: "c0000000-0000-4000-8000-00000000000a",
  otherCampaign: "c0000000-0000-4000-8000-00000000000b",
} as const;

const actor = (actorId: string): TestActor => ({ actorId, systemRole: "USER" });

const GM = actor(ID.gm);
const EDITOR = actor(ID.editor);
const PLAYER = actor(ID.player);

type Entry = {
  id: string;
  causedBy: { name: string } | null;
  causedByEntryId: string | null;
  delta: number;
  pointsAfter: number;
  source: string;
  note: string | null;
  reversesEntryId: string | null;
  reversedByEntryId: string | null;
};

type Account = {
  id: string;
  subject: { assetId: string; type: string; name: string; status: string; locationType: string | null };
  points: number;
  tier: string;
  entryCount: number;
  lastEntry: Entry | null;
  trend: number[];
  entries?: Entry[];
};

type Created = { id: string; assetId: string; version: number; assetVersion: number };

describe("reputation", () => {
  const pool = createPgPool(TEST_DB_URL);
  const db = createDrizzleDb(pool);
  let session: ReturnType<typeof buildTestApp>;
  const pushed: Array<{ userId: string } & PushMessage> = [];

  /** What the worker does: every recorded event to each of its durable handlers. */
  async function runDurableHandlers(): Promise<void> {
    const bus = appContainerOf(session.app).ports.eventBus;

    for (const row of await db.select().from(eventOutbox)) {
      const event: DomainEvent = {
        id: row.eventId,
        name: row.name,
        occurredAt: row.occurredAt,
        campaignId: row.campaignId,
        actorId: row.actorId,
        payload: row.payload,
      };
      for (const handler of bus.durableHandlersFor(row.name)) {
        await bus.handleDurable(event, handler);
      }
    }
    await db.delete(eventOutbox);
  }

  const base = `/api/v1/campaigns/${ID.campaign}`;
  const accountsUrl = `${base}/reputation/accounts`;

  const request = (as: TestActor, method: "GET" | "POST" | "PATCH", url: string, payload?: Record<string, unknown>) =>
    session.injectAs(as, { method, url, ...(payload ? { payload } : {}) });

  const content = async (path: string, payload: Record<string, unknown>): Promise<Created> => {
    const response = await request(GM, "POST", `${base}/${path}`, payload);

    expect({ status: response.statusCode, body: response.statusCode === 201 ? null : response.json() }).toEqual({ status: 201, body: null });

    return response.json() as Created;
  };

  const enable = async (enabled = true, extra: Record<string, unknown> = {}) => {
    const settings = (await request(GM, "GET", `${base}/settings`)).json() as { version: number };
    const response = await request(GM, "PATCH", `${base}/settings/reputation`, {
      enabled,
      ...extra,
      expectedVersion: settings.version,
    });

    expect(response.statusCode).toBe(200);
  };

  const open = async (subjectAssetId: string, extra: Record<string, unknown> = {}, as: TestActor = GM) => {
    const response = await request(as, "POST", accountsUrl, { subjectAssetId, ...extra });

    expect(response.statusCode).toBe(201);

    return response.json() as Account;
  };

  const adjust = (account: Account, delta: number, note = "Because", as: TestActor = GM) =>
    request(as, "POST", `${accountsUrl}/${account.id}/adjust`, { delta, note });

  const adjustOk = async (account: Account, delta: number, note = "Because") => {
    const response = await adjust(account, delta, note);

    expect(response.statusCode).toBe(200);

    return response.json() as Account;
  };

  beforeAll(async () => {
    session = buildTestApp({
      publicPorts: {
        pushPort: {
          enabled: true,
          async send(userId, message) {
            pushed.push({ userId, ...message });
          },
          tokenFor: (userId) => `beams-token-for-${userId}`,
          deleteUser: async () => undefined,
        },
      },
    });
    await session.app.ready();
  });

  beforeEach(async () => {
    pushed.length = 0;
    await db.insert(rulesets).values({
      id: ID.ruleset,
      code: "REPUTATION_MAIN",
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
    await db.insert(campaigns).values(
      [ID.campaign, ID.otherCampaign].map((id, index) => ({
        id,
        // One campaign each, so neither is over the plan's limit.
        ownerUserId: index === 0 ? ID.gm : ID.editor,
        slug: `campaign-${index}`,
        rulesetId: ID.ruleset,
        name: "Campaign",
        status: "ACTIVE" as const,
        createdBy: index === 0 ? ID.gm : ID.editor,
      })),
    );
    await db.insert(campaignMemberships).values([
      { campaignId: ID.campaign, userId: ID.gm, role: "EDITOR", createdBy: ID.gm },
      { campaignId: ID.campaign, userId: ID.editor, role: "EDITOR", createdBy: ID.gm },
      { campaignId: ID.campaign, userId: ID.player, role: "PLAYER", createdBy: ID.gm },
      { campaignId: ID.otherCampaign, userId: ID.editor, role: "EDITOR", createdBy: ID.editor },
    ]);
  });

  afterAll(async () => {
    await session.app.close();
    await pool.end();
  });

  it("exists only while the campaign keeps it, and never for players", async () => {
    const guard = await content("factions", { name: "Harbour guard", type: "GUARD" });

    const off = await request(GM, "GET", accountsUrl);
    expect(off.statusCode).toBe(404);
    expect(off.json().error.details).toEqual({ reason: "reputationDisabled" });
    expect((await request(GM, "POST", accountsUrl, { subjectAssetId: guard.assetId })).statusCode).toBe(404);

    await enable();
    const account = await open(guard.assetId, {}, EDITOR);
    expect(account).toMatchObject({ points: 0, tier: "NEUTRAL", entryCount: 0, lastEntry: null, trend: [] });

    expect((await request(PLAYER, "GET", accountsUrl)).statusCode).toBe(404);
    expect((await request(PLAYER, "GET", `${accountsUrl}/${account.id}`)).statusCode).toBe(404);
    expect((await adjust(account, 5, "Player", PLAYER)).statusCode).toBe(404);

    // Switching it off hides the accounts; they come back unchanged.
    await adjustOk(account, 25);
    await enable(false);
    expect((await request(GM, "GET", `${accountsUrl}/${account.id}`)).statusCode).toBe(404);
    await enable(true);
    const [again] = (await request(GM, "GET", accountsUrl)).json().data as Account[];
    expect(again).toMatchObject({ id: account.id, points: 25, tier: "RESPECTED" });
  });

  it("opens one account per faction, person, region or settlement of the campaign", async () => {
    await enable();
    const guard = await content("factions", { name: "Harbour guard", type: "GUARD" });
    const rovan = await content("npcs", { name: "Rovan" });
    const region = await content("locations", { name: "Northmark", type: "REGION" });
    const city = await content("locations", { name: "Greyhaven", type: "CITY" });
    const village = await content("locations", { name: "Phandalin", type: "VILLAGE" });
    const tower = await content("locations", { name: "Old tower", type: "BUILDING" });
    const goblin = await content("monsters", { name: "Goblin" });

    const started = await open(rovan.assetId, { points: 35, note: "Old friend" });
    expect(started).toMatchObject({
      subject: { assetId: rovan.assetId, type: "NPC", name: "Rovan", locationType: null },
      points: 35,
      tier: "RESPECTED",
      entryCount: 1,
      lastEntry: { delta: 35, pointsAfter: 35, source: "START", note: "Old friend" },
    });
    await open(guard.assetId);
    expect((await open(region.assetId)).subject).toMatchObject({ type: "LOCATION", locationType: "REGION" });

    const refused = async (subjectAssetId: string) => {
      const response = await request(GM, "POST", accountsUrl, { subjectAssetId });
      expect(response.statusCode).toBe(409);
      return (response.json() as { error: { details: { reason: string } } }).error.details.reason;
    };
    expect(await refused(guard.assetId)).toBe("accountExists");
    expect((await open(city.assetId)).subject).toMatchObject({ locationType: "CITY" });
    expect(await refused(tower.assetId)).toBe("subjectLevel");
    // A note without start points is kept as the start entry.
    expect((await open(village.assetId, { note: "Heard of us" })).lastEntry).toMatchObject({
      delta: 0,
      pointsAfter: 0,
      source: "START",
      note: "Heard of us",
    });
    expect(await refused(goblin.assetId)).toBe("subjectType");
    expect(await refused("d0000000-0000-4000-8000-0000000000ff")).toBe("subjectMissing");

    const foreign = await request(EDITOR, "POST", `/api/v1/campaigns/${ID.otherCampaign}/factions`, { name: "Foreign", type: "GUARD" });
    expect(await refused((foreign.json() as Created).assetId)).toBe("subjectMissing");

    const factions = (await request(GM, "GET", `${accountsUrl}?subjectType=FACTION,LOCATION`)).json().data as Account[];
    expect(factions.map((account) => account.subject.name)).toEqual(["Greyhaven", "Harbour guard", "Northmark", "Phandalin"]);
    const one = (await request(GM, "GET", `${accountsUrl}?subjectAssetId=${rovan.assetId}`)).json().data as Account[];
    expect(one.map((account) => account.id)).toEqual([started.id]);
  });

  it("changes the points within the limits, always with a note, and keeps every change", async () => {
    await enable();
    const guard = await content("factions", { name: "Harbour guard", type: "GUARD" });
    const account = await open(guard.assetId);

    expect((await request(GM, "POST", `${accountsUrl}/${account.id}/adjust`, { delta: 5 })).statusCode).toBe(400);
    expect((await adjust(account, 0)).statusCode).toBe(400);
    expect((await adjust(account, 5, "  ")).statusCode).toBe(400);

    await adjustOk(account, 50, "Saved the gate");
    const capped = await adjustOk(account, 80, "Saved the city");
    expect(capped).toMatchObject({ points: 100, tier: "ALLIED", trend: [50, 100] });
    expect(capped.lastEntry).toMatchObject({ delta: 50, pointsAfter: 100 });

    const atLimit = await adjust(account, 10);
    expect(atLimit.statusCode).toBe(409);
    expect(atLimit.json().error.details).toEqual({ reason: "atLimit" });

    const low = await adjustOk(account, -160, "Betrayed them");
    expect(low).toMatchObject({ points: -60, tier: "HOSTILE" });
    expect(low.entries?.map((entry) => entry.delta)).toEqual([-160, 50, 50]);

    const recent = (await request(GM, "GET", `${base}/reputation/entries?limit=2`)).json().data as (Entry & { subject: { name: string } })[];
    expect(recent.map((entry) => [entry.delta, entry.subject.name])).toEqual([
      [-160, "Harbour guard"],
      [50, "Harbour guard"],
    ]);
  });

  it("takes a change back with the opposite change, once", async () => {
    await enable();
    const guard = await content("factions", { name: "Harbour guard", type: "GUARD" });
    const account = await open(guard.assetId);
    const first = (await adjustOk(account, 30, "Helped")).lastEntry!;
    await adjustOk(account, -10, "Rude");

    const reverseUrl = (entryId: string) => `${accountsUrl}/${account.id}/entries/${entryId}/reverse`;
    const reversed = await request(GM, "POST", reverseUrl(first.id), {});
    expect(reversed.statusCode).toBe(200);
    const body = reversed.json() as Account;
    expect(body).toMatchObject({ points: -10, entryCount: 3 });
    expect(body.lastEntry).toMatchObject({ delta: -30, source: "MANUAL", note: null, reversesEntryId: first.id });
    expect(body.entries?.find((entry) => entry.id === first.id)).toMatchObject({
      reversedByEntryId: body.lastEntry!.id,
    });

    const twice = await request(GM, "POST", reverseUrl(first.id), {});
    expect(twice.statusCode).toBe(409);
    expect(twice.json().error.details).toEqual({ reason: "alreadyReversed" });
    const ofReversal = await request(GM, "POST", reverseUrl(body.lastEntry!.id), {});
    expect(ofReversal.json().error.details).toEqual({ reason: "isReversal" });
    expect((await request(PLAYER, "POST", reverseUrl(first.id), {})).statusCode).toBe(404);
  });

  it("refuses taking a change back that the limits would cut off", async () => {
    await enable();
    const guard = await content("factions", { name: "Harbour guard", type: "GUARD" });
    const account = await open(guard.assetId);
    const rude = (await adjustOk(account, -10, "Rude")).lastEntry!;
    await adjustOk(account, 105, "Saved the city");

    const cut = await request(GM, "POST", `${accountsUrl}/${account.id}/entries/${rude.id}/reverse`, {});
    expect(cut.statusCode).toBe(409);
    expect(cut.json().error.details).toEqual({ reason: "atLimit" });
  });

  it("answers the same change twice at once with a conflict, not an error", async () => {
    await enable();
    const guard = await content("factions", { name: "Harbour guard", type: "GUARD" });

    const opened = await Promise.all([
      request(GM, "POST", accountsUrl, { subjectAssetId: guard.assetId }),
      request(EDITOR, "POST", accountsUrl, { subjectAssetId: guard.assetId }),
    ]);
    expect(opened.map((response) => response.statusCode).sort()).toEqual([201, 409]);

    const account = (opened.find((response) => response.statusCode === 201)!.json()) as Account;
    const helped = (await adjustOk(account, 30, "Helped")).lastEntry!;
    const reverseUrl = `${accountsUrl}/${account.id}/entries/${helped.id}/reverse`;
    const reversed = await Promise.all([request(GM, "POST", reverseUrl, {}), request(EDITOR, "POST", reverseUrl, {})]);
    expect(reversed.map((response) => response.statusCode).sort()).toEqual([200, 409]);
    expect(reversed.find((response) => response.statusCode === 409)!.json().error.details).toEqual({ reason: "alreadyReversed" });
  });

  it("pushes a tier change to the game master unless they made it", async () => {
    await enable();
    const guard = await content("factions", { name: "Harbour guard", type: "GUARD" });
    const account = await open(guard.assetId, { points: 15 });
    await runDurableHandlers();
    expect(pushed).toEqual([]);

    // The game master's own change: they saw it in the app.
    await adjustOk(account, 10, "Helped");
    await runDurableHandlers();
    expect(pushed).toEqual([]);

    // An editor moves it on into the next tier.
    expect((await adjust(account, 40, "Saved the gate", EDITOR)).statusCode).toBe(200);
    await runDurableHandlers();
    expect(pushed).toEqual([
      {
        userId: ID.gm,
        title: "Harbour guard: jetzt Verbündet",
        body: "Der Ruf der Gruppe ist von Geachtet auf Verbündet gewechselt (Campaign).",
        deepLink: expect.stringContaining(`/k/${toShortId(ID.campaign)}-campaign-0/welt/ruf/${toShortId(account.id)}`),
      },
    ]);

    // Within a tier nothing comes, and the game master can switch it off.
    pushed.length = 0;
    expect((await adjust(account, 5, "More", EDITOR)).statusCode).toBe(200);
    await runDurableHandlers();
    expect(pushed).toEqual([]);
    const me = (await request(GM, "GET", "/api/v1/me")).json() as { settings: { notificationChannels: Record<string, unknown> } };
    const channels = { ...me.settings.notificationChannels, reputationTierChanged: { push: false } };
    expect((await session.injectAs(GM, { method: "PATCH", url: "/api/v1/me/settings", payload: { notificationChannels: channels } })).statusCode).toBe(200);
    expect((await adjust(account, -80, "Betrayed", EDITOR)).statusCode).toBe(200);
    await runDurableHandlers();
    expect(pushed).toEqual([]);
  });

  it("passes a share of a faction's change on to its district and city, and takes it back with it", async () => {
    await enable();
    const city = await content("locations", { name: "Deepwater", type: "CITY" });
    const harbour = await content("locations", { name: "Harbour district", type: "DISTRICT", parentId: city.id });
    const hall = await content("locations", { name: "Guild hall", type: "BUILDING", parentId: harbour.id });
    const guild = await content("factions", { name: "Thieves' guild", type: "UNDERGROUND", seatLocationAssetId: hall.assetId });
    const watch = await content("factions", { name: "City watch", type: "GUARD", seatLocationAssetId: city.assetId });

    const cityAccount = await open(city.assetId);
    const harbourAccount = await open(harbour.assetId);
    const guildAccount = await open(guild.assetId);
    await open(watch.assetId);
    const pointsOf = async (account: Account) => ((await request(GM, "GET", `${accountsUrl}/${account.id}`)).json() as Account);

    // +20 at the guild: a quarter (+5) to its district, a quarter of that (+1) to the city.
    const helped = (await adjustOk(guildAccount, 20, "Helped")).lastEntry!;
    const harbourNow = await pointsOf(harbourAccount);
    expect(harbourNow).toMatchObject({ points: 5 });
    expect(harbourNow.lastEntry).toMatchObject({ delta: 5, source: "SHARE", note: null, causedBy: { name: "Thieves' guild" } });
    const cityNow = await pointsOf(cityAccount);
    expect(cityNow.lastEntry).toMatchObject({ delta: 1, source: "SHARE", causedBy: { name: "Harbour district" } });

    // A change at the district by hand moves the city; a faction seated in the city moves it directly.
    await adjustOk(harbourAccount, 8, "Festival");
    expect((await pointsOf(cityAccount)).points).toBe(3);
    const [watchAccount] = (await request(GM, "GET", `${accountsUrl}?subjectAssetId=${watch.assetId}`)).json().data as Account[];
    await adjustOk(watchAccount!, -12, "Arrested us");
    expect((await pointsOf(cityAccount)).points).toBe(0);
    // Shares below one point book nothing.
    await adjustOk(watchAccount!, 3, "Small favour");
    expect((await pointsOf(cityAccount)).entryCount).toBe(3);

    // Taking the guild's change back takes its shares back too.
    expect((await request(GM, "POST", `${accountsUrl}/${guildAccount.id}/entries/${helped.id}/reverse`, {})).statusCode).toBe(200);
    expect((await pointsOf(harbourAccount)).points).toBe(8);
    expect((await pointsOf(cityAccount)).points).toBe(-1);

    // Switched off, nothing passes on.
    await enable(true, { sharePercent: 0 });
    await adjustOk(guildAccount, 40, "Big job");
    expect((await pointsOf(harbourAccount)).points).toBe(8);
  });

  it("shows the account's changes in the history of its subject, without undo", async () => {
    await enable();
    const guard = await content("factions", { name: "Harbour guard", type: "GUARD" });
    const account = await open(guard.assetId, { points: 20 });
    await adjustOk(account, 5);

    const history = await request(GM, "GET", `/api/v1/history/asset/${guard.assetId}?includeChildren=true`);
    expect(history.statusCode).toBe(200);
    const rows = history.json().data as { entityType: string; entityId: string; actionRevertible: boolean }[];
    const ids = (type: string) => new Set(rows.filter((row) => row.entityType === type).map((row) => row.entityId));
    expect(ids("reputationAccount")).toEqual(new Set([account.id]));
    expect(ids("reputationEntry").size).toBe(2);
    expect(rows.filter((row) => row.entityType.startsWith("reputation")).some((row) => row.actionRevertible)).toBe(false);
  });
});
