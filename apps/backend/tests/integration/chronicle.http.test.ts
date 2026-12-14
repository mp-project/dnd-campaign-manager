import { eq } from "drizzle-orm";

import { createDrizzleDb, createPgPool } from "#core/db/pool";
import { campaignMemberships, campaigns, chronicleEntries, eventOutbox, rulesets, users } from "#core/db/schema";
import type { DomainEvent } from "#core/events/DomainEvent";
import { appContainerOf } from "#src/app";
import type { ChronicleModuleDependencies } from "#src/modules/chronicle/index";
import { CHRONICLE_MODULE_DEPENDENCIES } from "#src/modules/chronicle/index";
import { buildTestApp, type TestActor } from "#test/helpers/buildTestApp";

const TEST_DB_URL =
  process.env.TEST_DATABASE_URL ?? "postgres://postgres:postgres@127.0.0.1:5321/dnd_campaign_manager_test";

const ID = {
  ruleset: "10000000-0000-4000-8000-000000002024",
  gm: "a0000000-0000-4000-8000-000000000001",
  player: "a0000000-0000-4000-8000-000000000002",
  other: "a0000000-0000-4000-8000-000000000003",
  editor: "a0000000-0000-4000-8000-000000000004",
  stranger: "a0000000-0000-4000-8000-000000000005",
  campaign: "c0000000-0000-4000-8000-00000000000a",
} as const;

const actor = (actorId: string): TestActor => ({ actorId, systemRole: "USER" });

const GM = actor(ID.gm);
const EDITOR = actor(ID.editor);
const PLAYER = actor(ID.player);
const OTHER = actor(ID.other);

const HOUR = 60 * 60 * 1000;
const at = (hoursFromNow: number) => new Date(Date.now() + hoursFromNow * HOUR).toISOString();

type EntryBody = {
  id: string;
  version: number;
  sessionId: string | null;
  kind: string;
  occurredAt: string;
  text: string | null;
  textHtml: string | null;
  code: string | null;
  params: Record<string, unknown>;
  subjectAssetId: string | null;
  visibility: "GM_ONLY" | "PLAYERS";
  visibleTo: string[] | null;
  openThread: boolean;
  resolvedAt: string | null;
};
type ListBody = { data: EntryBody[]; pageInfo: { nextCursor: string | null } };

describe("chronicle", () => {
  const pool = createPgPool(TEST_DB_URL);
  const db = createDrizzleDb(pool);
  let app: ReturnType<typeof buildTestApp>;

  const base = `/api/v1/campaigns/${ID.campaign}`;
  const request = (as: TestActor, method: "GET" | "POST" | "PATCH" | "DELETE", path: string, payload?: unknown) =>
    app.injectAs(as, { method, url: `${base}${path}`, ...(payload ? { payload: payload as Record<string, unknown> } : {}) });

  const write = async (payload: Record<string, unknown>, as: TestActor = GM): Promise<EntryBody> => {
    const response = await request(as, "POST", "/chronicle", payload);
    expect({ status: response.statusCode, body: response.statusCode === 201 ? null : response.json() }).toEqual({
      status: 201,
      body: null,
    });
    return response.json() as EntryBody;
  };
  const list = async (as: TestActor, query = ""): Promise<ListBody> =>
    (await request(as, "GET", `/chronicle${query}`)).json() as ListBody;

  const planSession = async (startsAt: string, endsAt: string) => {
    const response = await request(GM, "POST", "/sessions", { name: "Abend", startsAt, endsAt, participantIds: [ID.player] });
    expect(response.statusCode).toBe(201);
    return response.json() as { id: string };
  };

  const note = async (visibility: "ALL" | "GM_ONLY") => {
    const response = await request(GM, "POST", "/notes", { name: `Notiz ${visibility}`, content: "Text", visibility });
    expect(response.statusCode).toBe(201);
    return response.json() as { assetId: string };
  };

  /** What the worker does: every recorded event to each of its durable handlers (twice: idempotent). */
  async function runDurableHandlers(): Promise<void> {
    const bus = appContainerOf(app.app).ports.eventBus;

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
        await bus.handleDurable(event, handler);
      }
    }
    await db.delete(eventOutbox);
  }

  beforeAll(async () => {
    app = buildTestApp();
    await app.app.ready();
  });

  beforeEach(async () => {
    await db.insert(rulesets).values({
      id: ID.ruleset,
      code: "CHRONICLE_MAIN",
      name: "Ruleset",
      status: "ACTIVE",
      editionYear: 2024,
      sourceReference: {},
      licenseCode: "TEST",
    });
    await db.insert(users).values(
      [ID.gm, ID.player, ID.other, ID.editor, ID.stranger].map((id, index) => ({
        id,
        email: `${id}@example.test`,
        displayName: `User ${index}`,
        systemRole: "USER" as const,
        status: "ACTIVE" as const,
        emailVerifiedAt: new Date(),
      })),
    );
    await db.insert(campaigns).values({
      id: ID.campaign,
      ownerUserId: ID.gm,
      slug: "elaria",
      rulesetId: ID.ruleset,
      name: "Die Schatten von Elaria",
      status: "ACTIVE",
      createdBy: ID.gm,
    });
    await db.insert(campaignMemberships).values([
      { campaignId: ID.campaign, userId: ID.gm, role: "EDITOR", createdBy: ID.gm },
      { campaignId: ID.campaign, userId: ID.editor, role: "EDITOR", createdBy: ID.gm },
      { campaignId: ID.campaign, userId: ID.player, role: "PLAYER", createdBy: ID.gm },
      { campaignId: ID.campaign, userId: ID.other, role: "PLAYER", createdBy: ID.gm },
    ]);
  });

  afterAll(async () => {
    await app.app.close();
    await pool.end();
  });

  it("writes entries that belong to the session of their time, newest first", async () => {
    const evening = await planSession(at(-3), at(-1));

    const during = await write({ text: "Die Gruppe erreicht das **Nordtor**.", kind: "STORY", occurredAt: at(-2) });
    const between = await write({ text: "Zwischen den Abenden.", occurredAt: at(-48) });
    const moved = await write({ text: "Ausdrücklich ohne Session.", occurredAt: at(-2), sessionId: null });

    expect(during).toMatchObject({ sessionId: evening.id, kind: "STORY", visibility: "GM_ONLY", code: null });
    expect(during.textHtml).toContain("<strong>Nordtor</strong>");
    expect(between.sessionId).toBeNull();
    expect(moved.sessionId).toBeNull();

    const all = await list(GM);
    // `moved` was written a moment after `during`, both two hours ago; `between` two days ago.
    expect(all.data.map((entry) => entry.id)).toEqual([moved.id, during.id, between.id]);
    expect((await list(GM, `?sessionId=${evening.id}`)).data.map((entry) => entry.id)).toEqual([during.id]);
    expect((await list(GM, "?sessionId=none")).data.map((entry) => entry.id).sort()).toEqual([between.id, moved.id].sort());
    expect((await list(GM, "?kind=STORY")).data).toHaveLength(1);
    expect((await list(GM, "?q=nordtor")).data.map((entry) => entry.id)).toEqual([during.id]);

    // Paging.
    const first = await list(GM, "?limit=2");
    expect(first.data).toHaveLength(2);
    const second = await list(GM, `?limit=2&cursor=${first.pageInfo.nextCursor}`);
    expect(second.data).toHaveLength(1);
    expect(second.pageInfo.nextCursor).toBeNull();
  });

  it("shows players only what is shown to them and whose content they read", async () => {
    const shared = await note("ALL");
    const secret = await note("GM_ONLY");

    const gmOnly = await write({ text: "Nur für die Spielleitung" });
    const forAll = await write({ text: "Für alle", visibility: "PLAYERS" });
    const forOne = await write({ text: "Nur für Spieler 2", visibility: "PLAYERS", visibleTo: [ID.player] });
    const aboutShared = await write({ text: "Über die Notiz", visibility: "PLAYERS", subjectAssetId: shared.assetId });
    const aboutSecret = await write({ text: "Über das Geheimnis", visibility: "PLAYERS", subjectAssetId: secret.assetId });

    const forPlayer = (await list(PLAYER)).data.map((entry) => entry.id).sort();
    expect(forPlayer).toEqual([forAll.id, forOne.id, aboutShared.id].sort());
    expect((await list(OTHER)).data.map((entry) => entry.id).sort()).toEqual([forAll.id, aboutShared.id].sort());
    // Whom else an entry is shown to isn't the players' to know.
    expect((await list(PLAYER)).data.find((entry) => entry.id === forOne.id)?.visibleTo).toBeNull();

    expect((await list(EDITOR)).data.map((entry) => entry.id).sort()).toEqual(
      [gmOnly.id, forAll.id, forOne.id, aboutShared.id, aboutSecret.id].sort(),
    );
    expect((await request(PLAYER, "POST", "/chronicle", { text: "Ich auch" })).statusCode).toBe(403);
  });

  it("refuses unknown sessions, content and readers", async () => {
    expect((await request(GM, "POST", "/chronicle", { text: "X", sessionId: ID.campaign })).json().error.details).toEqual({
      reason: "sessionMissing",
    });
    expect((await request(GM, "POST", "/chronicle", { text: "X", subjectAssetId: ID.campaign })).json().error.details).toEqual({
      reason: "subjectMissing",
    });
    const outsider = await request(GM, "POST", "/chronicle", { text: "X", visibility: "PLAYERS", visibleTo: [ID.stranger] });
    expect(outsider.json().error.details).toEqual({ reason: "notMember", userIds: [ID.stranger] });
  });

  it("changes, resolves and deletes entries at the version seen", async () => {
    const entry = await write({ text: "Wohin ist der Wirt geflohen?", openThread: true });

    const changed = await request(GM, "PATCH", `/chronicle/${entry.id}`, { expectedVersion: entry.version, resolved: true });
    expect(changed.statusCode).toBe(200);
    const resolved = changed.json() as EntryBody;
    expect(resolved.resolvedAt).not.toBeNull();
    expect((await list(GM, "?openThreads=true")).data).toEqual([]);

    expect((await request(GM, "PATCH", `/chronicle/${entry.id}`, { expectedVersion: entry.version, text: "Neu" })).statusCode).toBe(412);

    const reopened = await request(EDITOR, "PATCH", `/chronicle/${entry.id}`, {
      expectedVersion: resolved.version,
      resolved: false,
      text: "Wohin ist der Wirt geflohen? Spur zur Brücke.",
    });
    expect(reopened.json()).toMatchObject({ resolvedAt: null, openThread: true, version: resolved.version + 1 });
    expect((await list(GM, "?openThreads=true")).data).toHaveLength(1);

    const plain = await write({ text: "Kein Faden" });
    expect(
      (await request(GM, "PATCH", `/chronicle/${plain.id}`, { expectedVersion: plain.version, resolved: true })).json().error
        .details,
    ).toEqual({ reason: "notThread" });

    const current = reopened.json() as EntryBody;
    expect((await request(GM, "DELETE", `/chronicle/${entry.id}?expectedVersion=${current.version - 1}`)).statusCode).toBe(412);
    expect((await request(GM, "DELETE", `/chronicle/${entry.id}?expectedVersion=${current.version}`)).statusCode).toBe(204);
    expect((await list(GM)).data.map((row) => row.id)).toEqual([plain.id]);
    expect((await request(GM, "PATCH", `/chronicle/${entry.id}`, { expectedVersion: current.version + 1, text: "X" })).statusCode).toBe(404);
  });

  it("records what other modules report once per event, keeping what was recorded", async () => {
    const evening = await planSession(at(-3), at(-1));
    const chronicle = appContainerOf(app.app).dependencies.require<ChronicleModuleDependencies>(CHRONICLE_MODULE_DEPENDENCIES);
    const report = {
      campaignId: ID.campaign,
      kind: "QUEST" as const,
      code: "quest.state",
      params: { state: "COMPLETED", run: 1 },
      subjectAssetId: null,
      visibility: "PLAYERS" as const,
      occurredAt: new Date(Date.now() - 2 * HOUR),
      sourceEventId: "e0000000-0000-4000-8000-000000000001",
      actorId: ID.gm,
    };

    const recorded = await chronicle.service.record(report);
    expect(recorded).toMatchObject({ sessionId: evening.id, code: "quest.state", text: null });
    expect(await chronicle.service.record(report)).toBeNull();
    expect(await db.select().from(chronicleEntries)).toHaveLength(1);

    const [entry] = (await list(PLAYER)).data;
    expect(entry).toMatchObject({ code: "quest.state", params: { state: "COMPLETED", run: 1 }, text: null, textHtml: null });

    const refused = await request(GM, "PATCH", `/chronicle/${entry?.id}`, { expectedVersion: entry?.version, text: "Anders" });
    expect(refused.json().error.details).toEqual({ reason: "recorded" });
    const hidden = await request(GM, "PATCH", `/chronicle/${entry?.id}`, { expectedVersion: entry?.version, visibility: "GM_ONLY", sessionId: null });
    expect(hidden.json()).toMatchObject({ visibility: "GM_ONLY", sessionId: null });
    expect((await list(PLAYER)).data).toEqual([]);
  });

  it("records quest states, reveals, secrets and attitudes for those who may read them", async () => {
    const quest = (await request(GM, "POST", "/quests", { name: "Das verlorene Siegel" })).json() as { id: string; assetId: string; version: number };
    const offered = await request(GM, "POST", `/quests/${quest.id}/state`, { state: "OFFERED", expectedVersion: quest.version });
    expect(offered.statusCode).toBe(200);
    await runDurableHandlers();

    const questEntry = (await list(GM)).data.find((entry) => entry.code === "quest.state");
    expect(questEntry).toMatchObject({ kind: "QUEST", params: { state: "OFFERED", run: 1 }, subjectAssetId: quest.assetId, visibility: "PLAYERS" });
    // Not shared yet: the player doesn't read the quest, so not its entry either.
    expect((await list(PLAYER)).data).toEqual([]);

    const share = await request(GM, "POST", "/shares", { assetId: quest.assetId, audience: "ALL_PLAYERS" });
    expect(share.statusCode).toBe(201);
    await runDurableHandlers();
    expect((await list(PLAYER)).data.map((entry) => entry.code).sort()).toEqual(["content.shared", "quest.state"]);

    const npc = (await request(GM, "POST", "/npcs", { name: "Wirt Bodo", secret: "Er ist ein Spion." })).json() as {
      id: string;
      assetId: string;
      version: number;
      assetVersion: number;
    };
    const changed = await request(GM, "PATCH", `/npcs/${npc.id}`, {
      expectedVersion: npc.version,
      expectedAssetVersion: npc.assetVersion,
      secretRevealed: true,
      attitude: "HOSTILE",
    });
    expect(changed.statusCode).toBe(200);
    await runDurableHandlers();

    const codes = (await list(GM)).data.map((entry) => entry.code).sort();
    expect(codes).toEqual(["content.secretRevealed", "content.shared", "npc.attitude", "quest.state"]);
    expect(await db.select().from(chronicleEntries)).toHaveLength(4);
    // The person isn't shared: nothing about it reaches the players.
    expect((await list(PLAYER)).data).toHaveLength(2);

    // Shared with the other player alone: the reveal is theirs, the secret reaches every reader of
    // the person; the attitude stays the game master's.
    const [otherMember] = await db
      .select({ id: campaignMemberships.id })
      .from(campaignMemberships)
      .where(eq(campaignMemberships.userId, ID.other));
    const npcShare = await request(GM, "POST", "/shares", {
      assetId: npc.assetId,
      audience: "SELECTED_PLAYERS",
      recipientMemberIds: [otherMember?.id],
    });
    expect(npcShare.statusCode).toBe(201);
    await runDurableHandlers();

    expect((await list(OTHER)).data.map((entry) => entry.code).sort()).toEqual([
      "content.secretRevealed",
      "content.shared",
      "content.shared",
      "quest.state",
    ]);
    expect((await list(PLAYER)).data).toHaveLength(2);
    const reveal = (await list(GM)).data.find((entry) => entry.code === "content.shared" && entry.subjectAssetId === npc.assetId);
    expect(reveal).toMatchObject({ kind: "NPC", visibleTo: [ID.other] });
  });
});
