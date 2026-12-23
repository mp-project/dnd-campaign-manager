import { eq } from "drizzle-orm";

import { createDrizzleDb, createPgPool } from "#core/db/pool";
import { campaignMemberships, campaigns, eventOutbox, itemInstances, mediaFiles, rulesets, users } from "#core/db/schema";
import type { DomainEvent } from "#core/events/DomainEvent";
import type { PushMessage } from "#core/push/index";
import { appContainerOf } from "#src/app";
import type { ResponseGameBoardDto } from "#src/modules/game-table/domain/dto/ResponseGameBoardDto";
import type { ResponseGameTableDto } from "#src/modules/game-table/domain/dto/ResponseGameTableDto";
import type { ResponseGameTableOpeningDto } from "#src/modules/game-table/domain/dto/ResponseGameTableOpeningDto";
import { buildTestApp, type TestActor } from "#test/helpers/buildTestApp";

const TEST_DB_URL =
  process.env.TEST_DATABASE_URL ?? "postgres://postgres:postgres@127.0.0.1:5321/dnd_campaign_manager_test";

const ID = {
  ruleset: "10000000-0000-4000-8000-000000002024",
  gm: "a0000000-0000-4000-8000-000000000001",
  player: "a0000000-0000-4000-8000-000000000002",
  stranger: "a0000000-0000-4000-8000-000000000003",
  editor: "a0000000-0000-4000-8000-000000000004",
  campaign: "c0000000-0000-4000-8000-00000000000a",
} as const;

const actor = (actorId: string): TestActor => ({ actorId, systemRole: "USER" });
const GM = actor(ID.gm);
const EDITOR = actor(ID.editor);
const PLAYER = actor(ID.player);

type Created = { id: string; assetId: string; version: number; assetVersion: number };

describe("game table", () => {
  const pool = createPgPool(TEST_DB_URL);
  const db = createDrizzleDb(pool);
  const pushed: Array<{ userId: string } & PushMessage> = [];
  let session: ReturnType<typeof buildTestApp>;

  const base = `/api/v1/campaigns/${ID.campaign}`;
  const tableUrl = `${base}/game-table`;

  const request = (as: TestActor, method: "GET" | "POST" | "PATCH" | "PUT" | "DELETE", url: string, payload?: Record<string, unknown>) =>
    session.injectAs(as, { method, url, ...(payload ? { payload } : {}) });

  async function ok<T>(response: { statusCode: number; json: () => unknown }, status = 200): Promise<T> {
    expect({ status: response.statusCode, body: response.statusCode === status ? null : response.json() }).toEqual({ status, body: null });
    return response.json() as T;
  }

  const create = async (path: string, payload: Record<string, unknown>) => ok<Created>(await request(GM, "POST", `${base}/${path}`, payload), 201);
  const table = async (as: TestActor = GM) => ok<ResponseGameTableDto>(await request(as, "GET", tableUrl));
  const act = async (path: string, payload: Record<string, unknown> = {}, as: TestActor = GM) =>
    ok<ResponseGameTableDto>(await request(as, "POST", `${tableUrl}/${path}`, payload));

  const expectRefused = (response: { statusCode: number; json: () => unknown }, reason: string) => {
    const body = response.json() as { error?: { details?: { reason?: string } } };
    expect({ status: response.statusCode, reason: body.error?.details?.reason }).toEqual({ status: 409, reason });
  };

  const planSession = (payload: Record<string, unknown> = {}) =>
    create("sessions", {
      name: "Der Überfall",
      startsAt: new Date(Date.now() + 2 * 24 * 60 * 60 * 1000).toISOString(),
      participantIds: [ID.player],
      ...payload,
    });

  const start = async (planned: Created, as: TestActor = GM) =>
    act("start", { sessionId: planned.id, expectedVersion: planned.version, presentUserIds: [ID.player] }, as);

  const goTo = async (from: ResponseGameTableDto, sectionId: string | null, extra: Record<string, unknown> = {}) =>
    act("scene", { sectionId, expectedVisitId: from.scene?.visitId ?? null, ...extra });

  /** Gate (bribe, fight) → inn (bribed; with the pass) or cell (fought); a side scene and the end. */
  async function story() {
    const flag = await create("flags", { name: "Hat den Passierschein", isSet: false });
    const storyline = await create("storylines", { name: "Schatten über Elaria" });
    const scene = (payload: Record<string, unknown>) => create(`storylines/${storyline.id}/sections`, payload);
    const gate = await scene({
      name: "Nordtor",
      kind: "START",
      outcomes: [
        { key: "bribe", label: "Bestochen" },
        { key: "fight", label: "Gekämpft" },
      ],
      steps: [{ key: "guard", title: "Die Wache", type: "CONVERSATION", durationMinutes: null, description: "", locationAssetId: null, npcAssetId: null, encounterAssetId: null }],
    });
    const inn = await scene({
      name: "Gasthaus",
      variants: [
        { key: "known", label: "Bekannt", condition: { type: "OUTCOME", sectionId: gate.id, outcomeKeys: ["fight"] }, readAloud: null, description: null, gmNotes: null, steps: null },
      ],
    });
    const cell = await scene({ name: "Kerker" });
    const side = await scene({ name: "Schmuggler", kind: "SIDE", entryCondition: { type: "SECTION_PLAYED", sectionId: inn.id } });
    const current = await ok<Created>(await request(GM, "GET", `${base}/storylines/${storyline.id}`));

    await ok(
      await request(GM, "PATCH", `${base}/storylines/${storyline.id}`, {
        expectedVersion: current.version,
        expectedAssetVersion: current.assetVersion,
        connections: [
          { key: "to-inn", fromSectionId: gate.id, toSectionId: inn.id, outcomeKeys: ["bribe"], note: null, condition: { type: "FLAG", flagId: flag.id }, routeKey: null },
          { key: "to-cell", fromSectionId: gate.id, toSectionId: cell.id, outcomeKeys: ["fight"], note: null, condition: null, routeKey: null },
        ],
      }),
    );

    return { flag, storyline, gate, inn, cell, side };
  }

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

      for (const handler of bus.durableHandlersFor(row.name)) await bus.handleDurable(event, handler);
    }
  }

  beforeAll(() => {
    session = buildTestApp({
      publicPorts: {
        pushPort: {
          enabled: true,
          tokenFor: (userId) => `token-${userId}`,
          deleteUser: async () => undefined,
          send: async (userId, message) => {
            pushed.push({ userId, ...message });
          },
        },
      },
    });
  });

  afterAll(async () => {
    await session.app.close();
    await pool.end();
  });

  beforeEach(async () => {
    pushed.length = 0;
    await db.insert(users).values(
      [ID.gm, ID.player, ID.stranger, ID.editor].map((id, index) => ({
        id,
        email: `table-${index}@example.com`,
        displayName: `Table ${index}`,
        emailVerifiedAt: new Date(),
      })),
    );
    await db.insert(rulesets).values({ id: ID.ruleset, code: "DND_5E_2024", name: "D&D 2024", editionYear: 2024, licenseCode: "CC_BY_4_0", createdBy: ID.gm });
    await db.insert(campaigns).values({ id: ID.campaign, name: "Elaria", slug: "elaria", ownerUserId: ID.gm, rulesetId: ID.ruleset, createdBy: ID.gm });
    await db.insert(campaignMemberships).values([
      { campaignId: ID.campaign, userId: ID.gm, role: "EDITOR", createdBy: ID.gm },
      { campaignId: ID.campaign, userId: ID.player, role: "PLAYER", createdBy: ID.gm },
      { campaignId: ID.campaign, userId: ID.editor, role: "EDITOR", createdBy: ID.gm },
    ]);
  });

  it("is hidden from players and empty before the first session", async () => {
    expect((await request(PLAYER, "GET", tableUrl)).statusCode).toBe(404);
    expect((await request(PLAYER, "POST", `${tableUrl}/pause`, { paused: true })).statusCode).toBe(404);
    expect(await table(EDITOR)).toEqual({ session: null, scene: null, board: null, visits: [], characters: [], places: [] });
    expectRefused(await request(GM, "POST", `${tableUrl}/scene`, { sectionId: null, expectedVisitId: null }), "notRunning");
  });

  it("starts a session at its start scene, tells the participants by push and shows them it runs", async () => {
    const { gate } = await story();
    const planned = await planSession({ startSectionAssetId: gate.assetId });
    const started = await start(planned);

    expect(started.session).toMatchObject({ id: planned.id, number: 1, pausedAt: null, presentUserIds: [ID.player] });
    expect(started.visits).toMatchObject([{ sectionId: gate.id, sectionName: "Nordtor", offPlan: false, leftAt: null, sessionId: planned.id }]);
    expect(await ok(await request(PLAYER, "GET", `${base}/sessions/${planned.id}`))).toMatchObject({ view: "PLAYER", state: "RUNNING" });
    expect(await ok<{ upcoming: unknown[] }>(await request(PLAYER, "GET", "/api/v1/me/sessions"))).toMatchObject({ upcoming: [{ id: planned.id, state: "RUNNING" }] });

    await runDurableHandlers();
    expect(pushed).toMatchObject([{ userId: ID.player, title: "Session 1 hat begonnen" }]);
    expect(pushed[0]?.deepLink).toContain("/spiel/sessions/");
    expect(await ok(await request(GM, "GET", `${base}/chronicle`))).toMatchObject({
      data: [{ code: "scene.entered", subjectAssetId: gate.assetId, sessionId: planned.id, visibility: "GM_ONLY" }],
    });
  });

  it("opens with everything its first page shows, as the single routes answer it", async () => {
    const openingUrl = `${tableUrl}/opening`;
    const opening = async () => ok<ResponseGameTableOpeningDto>(await request(GM, "GET", openingUrl));

    expect((await request(PLAYER, "GET", openingUrl)).statusCode).toBe(404);
    expect((await request(actor(ID.stranger), "GET", openingUrl)).statusCode).toBe(404);
    expect(await opening()).toEqual({ table: await table(), session: null, section: null, storyline: null, flags: [] });

    const { gate, storyline } = await story();
    const planned = await planSession({ startSectionAssetId: gate.assetId });
    await start(planned);

    expect(await opening()).toEqual({
      table: await table(),
      session: await ok(await request(GM, "GET", `${base}/sessions/${planned.id}`)),
      section: await ok(await request(GM, "GET", `${base}/storylines/${storyline.id}/sections/${gate.id}`)),
      storyline: await ok(await request(GM, "GET", `${base}/storylines/${storyline.id}`)),
      flags: (await ok<{ data: unknown[] }>(await request(GM, "GET", `${base}/flags`))).data,
    });
  });

  it("runs one session at a time, which isn't started, archived or called off meanwhile", async () => {
    const first = await planSession();
    const second = await planSession({ name: "Die Flucht" });
    const running = await start(first);

    expectRefused(await request(GM, "POST", `${tableUrl}/start`, { sessionId: second.id, expectedVersion: second.version, presentUserIds: [] }), "otherRunning");
    expectRefused(await request(GM, "POST", `${tableUrl}/start`, { sessionId: first.id, expectedVersion: first.version, presentUserIds: [] }), "running");
    expectRefused(await request(GM, "POST", `${base}/sessions/${first.id}/cancel`, { expectedVersion: running.session?.version }), "running");
    expectRefused(await request(GM, "DELETE", `${base}/sessions/${first.id}?expectedAssetVersion=${first.assetVersion}`), "running");
    expectRefused(await request(PLAYER, "PUT", `${base}/sessions/${first.id}/response`, { response: "YES" }), "started");
  });

  it("refuses an outdated version and people who aren't members", async () => {
    const planned = await planSession();
    const payload = { sessionId: planned.id, expectedVersion: planned.version, presentUserIds: [ID.stranger] };

    expectRefused(await request(GM, "POST", `${tableUrl}/start`, payload), "notMember");
    expect((await request(GM, "POST", `${tableUrl}/start`, { ...payload, presentUserIds: [], expectedVersion: 9 })).statusCode).toBe(412);
    expect((await table()).session).toBeNull();
  });

  it("takes the start back and starts again", async () => {
    const planned = await planSession();

    await start(planned);
    expect((await act("withdraw-start")).session).toBeNull();

    const again = await ok<Created & { state: string }>(await request(GM, "GET", `${base}/sessions/${planned.id}`));

    expect(again.state).toBe("DRAFT");
    expect((await start(again)).session?.id).toBe(planned.id);
  });

  it("closes a running session before its planned start", async () => {
    const running = await start(await planSession());
    const closed = await ok<{ state: string; startedAt: string | null }>(
      await request(GM, "POST", `${base}/sessions/${running.session?.id}/close`, {
        expectedVersion: running.session?.version,
        playedMinutes: 180,
        attendeeIds: [ID.player],
        recap: "",
        protocol: "",
        protocolShared: false,
      }),
    );

    expect(closed).toMatchObject({ state: "PLAYED", startedAt: running.session?.startedAt });
    expect((await table()).session).toBeNull();
    await start(await planSession({ name: "Die Flucht" }));
  });

  it("pauses and goes on, the same state twice changing nothing", async () => {
    await start(await planSession());
    const paused = await act("pause", { paused: true }, EDITOR);

    expect(paused.session?.pausedAt).not.toBeNull();
    expect((await act("pause", { paused: true })).session?.pausedAt).toBe(paused.session?.pausedAt);

    const on = await act("pause", { paused: false });

    expect(on.session?.pausedAt).toBeNull();
    expect((await act("pause", { paused: false })).session?.pausedMs).toBe(on.session?.pausedMs);
  });

  it("evaluates ways, variants and side scenes and notes what the group did", async () => {
    const { flag, gate, inn, cell, side } = await story();
    const atGate = await start(await planSession({ startSectionAssetId: gate.assetId }));

    expect(atGate.scene).toMatchObject({
      activeVariantKey: null,
      ways: [
        { key: "to-inn", check: { result: "UNMET", facts: [{ path: "", result: "UNMET", actual: null }] } },
        { key: "to-cell", check: { result: "MET", facts: [] } },
      ],
      sideScenes: [{ sectionId: side.id, visits: 0, check: { result: "UNMET" } }],
    });

    await ok(await request(GM, "PATCH", `${base}/flags/${flag.id}`, { expectedVersion: 1, isSet: true }));
    expect((await table()).scene?.ways[0]?.check.result).toBe("MET");

    const inInn = await goTo(atGate, inn.id);

    expect(inInn.visits).toMatchObject([
      { sectionId: gate.id, outcomeKey: "bribe", offPlan: false },
      { sectionId: inn.id, outcomeKey: null, offPlan: false, leftAt: null },
    ]);
    expect(inInn.scene).toMatchObject({ activeVariantKey: null, sideScenes: [{ check: { result: "MET" } }] });

    const gateVisit = inInn.visits[0]?.id;
    const corrected = await ok<ResponseGameTableDto>(await request(GM, "PATCH", `${tableUrl}/visits/${gateVisit}`, { outcomeKey: "fight" }));

    expect(corrected.scene?.activeVariantKey).toBe("known");
    expect((await goTo(corrected, cell.id)).visits.at(-1)).toMatchObject({ sectionId: cell.id, offPlan: true });
  });

  it("ticks steps and refuses outcomes and steps the scene doesn't have", async () => {
    const { gate } = await story();
    const atGate = await start(await planSession({ startSectionAssetId: gate.assetId }));
    const visit = `${tableUrl}/visits/${atGate.scene?.visitId}`;

    expect((await ok<ResponseGameTableDto>(await request(GM, "PATCH", visit, { step: { key: "guard", done: true } }))).visits[0]?.doneStepKeys).toEqual(["guard"]);
    expect((await ok<ResponseGameTableDto>(await request(GM, "PATCH", visit, { step: { key: "guard", done: false } }))).visits[0]?.doneStepKeys).toEqual([]);
    expectRefused(await request(GM, "PATCH", visit, { step: { key: "nothing", done: true } }), "stepMissing");
    expectRefused(await request(GM, "PATCH", visit, { outcomeKey: "nothing" }), "outcomeMissing");
    expect((await request(GM, "PATCH", visit, {})).statusCode).toBe(400);
  });

  it("takes changes of scene back one by one, into free play and out of it", async () => {
    const { gate, cell } = await story();
    const free = await start(await planSession());

    expect(free.scene).toBeNull();
    const atGate = await goTo(free, gate.id);
    const inCell = await goTo(atGate, cell.id, { outcomeKey: "fight" });
    const playing = await goTo(inCell, null);

    expect(playing.scene).toBeNull();
    expectRefused(await request(GM, "POST", `${tableUrl}/scene`, { sectionId: gate.id, expectedVisitId: inCell.scene?.visitId }), "sceneChanged");

    expect((await act("scene/back", { expectedVisitId: null })).scene?.sectionId).toBe(cell.id);
    const back = await act("scene/back", { expectedVisitId: inCell.scene?.visitId });

    expect(back.visits).toMatchObject([{ sectionId: gate.id, outcomeKey: "fight", leftAt: null }]);
    expect((await act("scene/back", { expectedVisitId: back.scene?.visitId })).visits).toEqual([]);
    expectRefused(await request(GM, "POST", `${tableUrl}/scene/back`, { expectedVisitId: null }), "nothingToTakeBack");
  });

  it("takes over the effects of a scene once, each at its outcome", async () => {
    const item = await create("items", { name: "Heiltrank", code: "heiltrank", category: "ADVENTURING_GEAR", status: "ACTIVE" });
    const quest = await create("quests", { name: "Der alte Turm", status: "ACTIVE" });
    const flag = await create("flags", { name: "Tor offen", isSet: false });
    const aria = await create("characters", { name: "Aria", playerId: ID.player, abilities: { str: 10, dex: 14, con: 12, int: 10, wis: 13, cha: 8 } });
    const storyline = await create("storylines", { name: "Schatten über Elaria" });
    const gate = await create(`storylines/${storyline.id}/sections`, {
      name: "Nordtor",
      kind: "START",
      outcomes: [{ key: "bribe", label: "Bestochen" }],
      effects: [
        { key: "flag", outcomeKey: null, note: null, type: "FLAG", flagId: flag.id, set: true },
        { key: "quest", outcomeKey: "bribe", note: null, type: "QUEST_STATE", questAssetId: quest.assetId, state: "ACCEPTED" },
        { key: "item", outcomeKey: null, note: null, type: "ITEM", itemAssetId: item.assetId, quantity: 2 },
      ],
    });
    const atGate = await start(await planSession({ startSectionAssetId: gate.assetId }));
    const visit = `visits/${atGate.scene?.visitId}`;

    expect((await act(`${visit}/effects/flag`)).visits[0]?.appliedEffectKeys).toEqual(["flag"]);
    expectRefused(await request(GM, "POST", `${tableUrl}/${visit}/effects/flag`, {}), "effectApplied");
    expectRefused(await request(GM, "POST", `${tableUrl}/${visit}/effects/quest`, {}), "effectOutcome");
    expectRefused(await request(GM, "POST", `${tableUrl}/${visit}/effects/item`, {}), "characterMissing");
    await ok(await request(GM, "PATCH", `${tableUrl}/${visit}`, { outcomeKey: "bribe" }));
    await act(`${visit}/effects/quest`);
    expect((await act(`${visit}/effects/item`, { characterAssetId: aria.assetId })).visits[0]?.appliedEffectKeys).toEqual(["flag", "quest", "item"]);

    expect(await ok(await request(GM, "GET", `${base}/quests/${quest.id}`))).toMatchObject({ state: "ACCEPTED" });
    const pieces = await db.select().from(itemInstances);
    expect(pieces).toHaveLength(2);
    for (const piece of pieces) expect(piece).toMatchObject({ itemAssetId: item.assetId, quantity: 1, ownerAssetId: aria.assetId });
  });

  it("notes no outcome when told there is none", async () => {
    const { gate, inn } = await story();
    const atGate = await start(await planSession({ startSectionAssetId: gate.assetId }));

    expect((await goTo(atGate, inn.id, { outcomeKey: null })).visits[0]?.outcomeKey).toBeNull();
  });

  it("goes on in the next session where the group stopped", async () => {
    const { gate } = await story();
    const first = await start(await planSession({ startSectionAssetId: gate.assetId }));

    await ok(
      await request(GM, "POST", `${base}/sessions/${first.session?.id}/close`, {
        expectedVersion: first.session?.version,
        playedMinutes: null,
        attendeeIds: [],
        recap: "",
        protocol: "",
        protocolShared: false,
      }),
    );
    expect((await table()).scene?.sectionId).toBe(gate.id);
    expect((await start(await planSession({ name: "Die Flucht" }))).visits).toHaveLength(1);
  });

  it("splits the group over places and remembers who was where", async () => {
    const harbor = await create("locations", { name: "Hafen", type: "CITY" });
    const aria = await create("characters", { name: "Aria", playerId: ID.player, abilities: { str: 10, dex: 14, con: 12, int: 10, wis: 13, cha: 8 } });
    const brom = await create("characters", { name: "Brom", abilities: { str: 10, dex: 14, con: 12, int: 10, wis: 13, cha: 8 } });

    await start(await planSession());
    const arrived = await act("whereabouts", { characterAssetIds: [aria.assetId], locationAssetId: harbor.assetId });

    expect(arrived.characters).toMatchObject([
      { name: "Aria", present: true, locationAssetId: harbor.assetId },
      { name: "Brom", present: false, locationAssetId: null },
    ]);
    await act("whereabouts", { characterAssetIds: [aria.assetId, brom.assetId], locationAssetId: harbor.assetId });
    const left = await act("whereabouts", { characterAssetIds: [aria.assetId], locationAssetId: null });

    expect(left.characters[0]?.locationAssetId).toBeNull();
    expect(left.places).toHaveLength(1);
    expect(left.places[0]?.visitedBy).toEqual(expect.arrayContaining([aria.assetId, brom.assetId]));
    expect((await request(GM, "POST", `${tableUrl}/whereabouts`, { characterAssetIds: [harbor.assetId], locationAssetId: null })).statusCode).toBe(404);
    expect((await request(GM, "POST", `${tableUrl}/whereabouts`, { characterAssetIds: [aria.assetId], locationAssetId: brom.assetId })).statusCode).toBe(404);

    const events = await db.select().from(eventOutbox).where(eq(eventOutbox.name, "game-table.location.entered"));

    expect(events.map((row) => (row.payload as { chronicle: { params: unknown } }).chronicle.params)).toEqual([
      { whole: true, count: 1, characterAssetId: aria.assetId },
      { whole: true, count: 1, characterAssetId: brom.assetId },
    ]);
  });

  describe("the players' board", () => {
    const board = async (as: TestActor = PLAYER) => ok<ResponseGameBoardDto>(await request(as, "GET", `${base}/board`));
    const show = (assetId: string | null, variantKey: string | null = null, as: TestActor = GM) =>
      request(as, "PUT", `${tableUrl}/board`, { assetId, variantKey });
    const sharesOf = async (as: TestActor = GM) =>
      (await ok<{ data: { id: string }[] }>(await request(as, "GET", `${base}/shares`))).data;

    it("is there for members only and empty until something is shown", async () => {
      const { gate } = await story();

      expect(await board()).toEqual({ session: null, shown: null });
      expect((await request(actor(ID.stranger), "GET", `${base}/board`)).statusCode).toBe(404);
      expect((await show(gate.assetId, null, PLAYER)).statusCode).toBe(404);
      expectRefused(await show(gate.assetId), "notRunning");

      await start(await planSession({ startSectionAssetId: gate.assetId }));
      expect(await board()).toMatchObject({ session: { name: "Der Überfall", pausedAt: null }, shown: null });
    });

    it("keeps the session's name from a player who isn't invited", async () => {
      await start(await planSession({ participantIds: [] }));

      expect((await board()).session?.name).toBeNull();
      expect((await board(GM)).session?.name).toBe("Der Überfall");
    });

    it("shows of a scene the text of its variant, never its name, and shares nothing", async () => {
      const storyline = await create("storylines", { name: "Verrat" });
      const scene = await create(`storylines/${storyline.id}/sections`, {
        name: "Der Wirt ist der Verräter",
        readAloud: "Der Raum ist **warm**.",
        variants: [{ key: "cold", label: "Nacht", condition: null, readAloud: "Es ist kalt.", description: null, gmNotes: null, steps: null }],
      });

      await start(await planSession());
      expect((await ok<ResponseGameTableDto>(await show(scene.assetId))).board).toMatchObject({ assetId: scene.assetId, variantKey: null });

      const shown = await board();
      expect(shown.shown).toMatchObject({ kind: "SCENE", picture: null, readAloudHtml: expect.stringContaining("<strong>warm</strong>") });
      expect(JSON.stringify(shown)).not.toContain("Verräter");

      await ok(await show(scene.assetId, "cold"));
      expect((await board()).shown).toMatchObject({ readAloudHtml: expect.stringContaining("kalt") });
      expect(await sharesOf()).toHaveLength(0);
    });

    it("lets players read story content only while it lies on the board, sharing nothing", async () => {
      const harbor = await create("locations", { name: "Hafen", type: "CITY" });
      const detail = () => request(PLAYER, "GET", `${base}/locations/${harbor.id}`);
      const listed = async () => ok<{ data: { id: string }[] }>(await request(PLAYER, "GET", `${base}/locations`));

      expect((await detail()).statusCode).toBe(404);
      await start(await planSession());
      await ok(await show(harbor.assetId));

      expect((await board()).shown).toMatchObject({ kind: "CONTENT", asset: { id: harbor.assetId, assetType: "LOCATION", title: "Hafen" } });
      expect((await table()).board).toMatchObject({ assetId: harbor.assetId });
      expect(await ok<{ view: string }>(await detail())).toMatchObject({ view: "PLAYER" });
      expect((await listed()).data.map(({ id }) => id)).not.toContain(harbor.id);
      expect(await sharesOf()).toHaveLength(0);

      expect((await ok<ResponseGameTableDto>(await show(null))).board).toBeNull();
      expect((await board()).shown).toBeNull();
      expect((await detail()).statusCode).toBe(404);

      const { gate } = await story();
      await ok(await show(gate.assetId));
      expect((await request(PLAYER, "GET", `${base}/assets/${gate.assetId}/frame`)).statusCode).toBe(404);
    });

    it("refuses what can't be shown", async () => {
      const draft = await create("locations", { name: "Kerker", type: "CITY", status: "DRAFT" });
      const { storyline } = await story();

      await start(await planSession());
      expect((await show(storyline.assetId)).statusCode).toBe(409);
      expect((await show(draft.assetId)).statusCode).toBe(409);
      expect((await show(ID.stranger)).statusCode).toBe(404);
      expect(await sharesOf()).toHaveLength(0);
    });

    it("shows a character to whoever reads it, without sharing it", async () => {
      const aria = await create("characters", { name: "Aria", playerId: ID.player, abilities: { str: 10, dex: 14, con: 12, int: 10, wis: 13, cha: 8 } });

      await start(await planSession());
      expect((await ok<ResponseGameTableDto>(await show(aria.assetId))).board).toMatchObject({ assetId: aria.assetId, assetType: "PLAYER_CHARACTER", mediaId: null });
      expect((await board()).shown).toMatchObject({ kind: "CONTENT", asset: { id: aria.assetId, title: "Aria" } });
      expect(await sharesOf()).toHaveLength(0);
    });

    it("lets players read unreleased rule content while it lies on the board, without releasing or listing it", async () => {
      const potion = await create("items", { name: "Heiltrank", code: "heiltrank", category: "ADVENTURING_GEAR", status: "ACTIVE" });
      const detail = () => request(PLAYER, "GET", `${base}/catalog/items/${potion.id}`);
      const listed = async () => ok<{ data: { id: string }[] }>(await request(PLAYER, "GET", `${base}/catalog/items`));

      expect((await detail()).statusCode).toBe(404);
      await start(await planSession());
      expect((await ok<ResponseGameTableDto>(await show(potion.assetId))).board).toMatchObject({ assetId: potion.assetId, assetType: "ITEM" });
      expect((await board()).shown).toMatchObject({ kind: "CONTENT", asset: { id: potion.assetId, title: "Heiltrank" } });
      expect((await detail()).statusCode).toBe(200);
      expect((await listed()).data.map(({ id }) => id)).not.toContain(potion.id);
      expect(await sharesOf()).toHaveLength(0);

      await ok(await show(null));
      expect((await detail()).statusCode).toBe(404);
      expect((await request(GM, "GET", `${base}/catalog/items/${potion.id}`)).statusCode).toBe(200);
    });

    it("shows one of the campaign's pictures by itself while it is shown, and nothing else", async () => {
      const file = (mimeType: string, campaignId: string = ID.campaign) => ({
        campaignId,
        scope: "CAMPAIGN" as const,
        storageKey: `media/${campaignId}/${mimeType.replace("/", ".")}`,
        originalName: "handout",
        mimeType,
        sizeBytes: 4,
        sha256: "c".repeat(64),
        status: "READY" as const,
        uploadedBy: ID.gm,
      });
      const [picture, letter] = await db
        .insert(mediaFiles)
        .values([file("image/png"), file("application/pdf")])
        .returning({ id: mediaFiles.id });
      const showPicture = (mediaId: string) => request(GM, "PUT", `${tableUrl}/board`, { assetId: null, mediaId });

      await start(await planSession());
      expect((await ok<ResponseGameTableDto>(await showPicture(picture!.id))).board).toMatchObject({ assetId: null, mediaId: picture!.id });
      expect((await board()).shown).toMatchObject({ kind: "PICTURE", picture: null });
      expect(await sharesOf()).toHaveLength(0);

      expectRefused(await showPicture(letter!.id), "notPicture");
      expect((await showPicture(ID.stranger)).statusCode).toBe(404);
      expect((await ok<ResponseGameTableDto>(await show(null))).board).toBeNull();
    });

    it("answers whoever looks through a player's eyes as that player", async () => {
      const harbor = await create("locations", { name: "Hafen", type: "CITY" });
      const [member] = await db.select().from(campaignMemberships).where(eq(campaignMemberships.userId, ID.player));

      await ok(
        await request(GM, "POST", `${base}/shares`, { assetId: harbor.assetId, audience: "SELECTED_PLAYERS", recipientMemberIds: [member?.id] }),
        201,
      );
      await start(await planSession({ participantIds: [] }));
      const asPlayer = async (who: string) =>
        ok<ResponseGameBoardDto>(await session.injectAs(GM, { method: "GET", url: `${base}/board`, headers: { "x-view-as": who } }));

      expect((await asPlayer(ID.player)).session?.name).toBeNull();
      expect((await board(GM)).session?.name).toBe("Der Überfall");
    });
  });
});
