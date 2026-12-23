import { eq } from "drizzle-orm";

import { createDrizzleDb, createPgPool } from "#core/db/pool";
import { campaignMemberships, campaigns, eventOutbox, notifications, rulesets, sessions, users } from "#core/db/schema";
import type { EmailMessage } from "#core/email/port";
import type { DomainEvent } from "#core/events/DomainEvent";
import type { PushMessage } from "#core/push/index";
import { appContainerOf } from "#src/app";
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

const DAY = 24 * 60 * 60 * 1000;
const HOUR = 60 * 60 * 1000;
const inHours = (hours: number) => new Date(Date.now() + hours * HOUR).toISOString();
const inDays = (days: number, hours = 19) => {
  const date = new Date(Date.now() + days * DAY);
  date.setUTCHours(hours, 0, 0, 0);
  return date.toISOString();
};

type SessionBody = {
  view: "FULL" | "PLAYER";
  id: string;
  assetId: string;
  version: number;
  assetVersion: number;
  number: number;
  name: string;
  state: string;
  startsAt: string;
  endsAt: string | null;
  place: string | null;
  agenda?: string;
  participantIds: string[];
  answers: Array<{ userId: string; response: string }>;
  ownResponse: string | null;
  references?: Array<{ assetId: string; name: string }>;
};

describe("sessions", () => {
  const pool = createPgPool(TEST_DB_URL);
  const db = createDrizzleDb(pool);
  let session: ReturnType<typeof buildTestApp>;
  const pushed: Array<{ userId: string } & PushMessage> = [];
  const sent: EmailMessage[] = [];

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
  }

  const base = `/api/v1/campaigns/${ID.campaign}`;
  const url = (path = "") => `${base}/sessions${path}`;

  const request = (as: TestActor, method: "GET" | "POST" | "PATCH" | "PUT" | "DELETE", path: string, payload?: unknown) =>
    session.injectAs(as, { method, url: url(path), ...(payload ? { payload: payload as Record<string, unknown> } : {}) });

  const plan = async (payload: Record<string, unknown> = {}, as: TestActor = GM): Promise<SessionBody> => {
    const response = await request(as, "POST", "", {
      name: "Das Siegel von Rabenhöhe",
      startsAt: inDays(7),
      endsAt: inDays(7, 23),
      participantIds: [ID.player, ID.other],
      ...payload,
    });

    expect({ status: response.statusCode, body: response.statusCode === 201 ? null : response.json() }).toEqual({
      status: 201,
      body: null,
    });

    return response.json() as SessionBody;
  };

  const invite = async (record: SessionBody, payload: Record<string, unknown> = {}): Promise<SessionBody> => {
    const response = await request(GM, "POST", `/${record.id}/invite`, { expectedVersion: record.version, ...payload });

    expect(response.statusCode).toBe(200);

    return response.json() as SessionBody;
  };

  const update = (record: SessionBody, payload: Record<string, unknown>) =>
    request(GM, "PATCH", `/${record.id}`, {
      expectedVersion: record.version,
      expectedAssetVersion: record.assetVersion,
      ...payload,
    });

  const answer = (as: TestActor, record: SessionBody, response: "YES" | "MAYBE" | "NO") =>
    request(as, "PUT", `/${record.id}/response`, { response });

  const lettersOf = (userId: string) =>
    db.select().from(notifications).where(eq(notifications.userId, userId));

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
        emailPort: {
          async send(message) {
            sent.push(message);
          },
        },
      },
    });
    await session.app.ready();
  });

  beforeEach(async () => {
    pushed.length = 0;
    sent.length = 0;
    await db.insert(rulesets).values({
      id: ID.ruleset,
      code: "SESSIONS_MAIN",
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
        displayName: index === 0 ? "Lea" : `User ${index}`,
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
    await session.app.close();
    await pool.end();
  });

  it("plans drafts with the campaign's next number that only game master and editors read", async () => {
    const first = await plan({ agenda: "Am Nordtor" });
    const second = await plan({ name: "Unter der Festung" }, EDITOR);

    expect(first).toMatchObject({ view: "FULL", number: 1, state: "DRAFT", agenda: "Am Nordtor", answers: [] });
    expect(second.number).toBe(2);

    const forEditor = (await request(EDITOR, "GET", "")).json() as { data: SessionBody[] };
    expect(forEditor.data.map((entry) => entry.number).sort()).toEqual([1, 2]);

    // Drafts stay hidden from the participants they name.
    expect((await request(PLAYER, "GET", "")).json()).toEqual({ data: [] });
    expect((await request(PLAYER, "GET", `/${first.id}`)).statusCode).toBe(404);
    expect((await request(PLAYER, "POST", "", { name: "Mein Abend", startsAt: inDays(3) })).statusCode).toBe(403);
  });

  it("refuses times out of order, outsiders and content it can't name", async () => {
    const times = await request(GM, "POST", "", { name: "X", startsAt: inDays(5), endsAt: inDays(4) });
    expect(times.statusCode).toBe(400);

    const late = await request(GM, "POST", "", { name: "X", startsAt: inDays(5), replyBy: inDays(6) });
    expect(late.statusCode).toBe(400);

    const outsider = await request(GM, "POST", "", { name: "X", startsAt: inDays(5), participantIds: [ID.stranger] });
    expect(outsider.statusCode).toBe(409);
    expect(outsider.json().error.details).toMatchObject({ reason: "notMember", userIds: [ID.stranger] });

    const other = await plan();
    const named = await request(GM, "POST", "", { name: "X", startsAt: inDays(5), startSectionAssetId: other.assetId });
    expect(named.statusCode).toBe(409);
    expect(named.json().error.details.issues).toEqual([
      expect.objectContaining({ path: ["startSectionAssetId"], code: "REFERENCE_MISSING" }),
    ]);

    const prepared = await request(GM, "POST", "", { name: "X", startsAt: inDays(5), preparedAssetIds: [other.assetId] });
    expect(prepared.statusCode).toBe(409);
  });

  it("invites the participants, who then read the player view and answer", async () => {
    const draft = await plan({ agenda: "Spoiler", announcement: "Bringt das Siegel mit." });

    const empty = await plan({ participantIds: [] });
    expect((await request(GM, "POST", `/${empty.id}/invite`, { expectedVersion: empty.version })).json().error.details).toEqual({
      reason: "noParticipants",
    });
    expect((await request(GM, "POST", `/${draft.id}/invite`, { expectedVersion: draft.version + 1 })).statusCode).toBe(412);

    const invited = await invite(draft, { invitationMessage: "Hallo zusammen" });
    expect(invited).toMatchObject({ state: "INVITED", number: 1 });
    expect((await request(GM, "POST", `/${draft.id}/invite`, { expectedVersion: invited.version })).json().error.details).toEqual({
      reason: "notDraft",
    });

    const forPlayer = (await request(PLAYER, "GET", `/${draft.id}`)).json() as SessionBody & Record<string, unknown>;
    expect(forPlayer).toMatchObject({ view: "PLAYER", name: "Das Siegel von Rabenhöhe", invitationMessage: "Hallo zusammen" });
    expect(forPlayer.announcementHtml).toContain("Bringt das Siegel mit.");
    expect(forPlayer).not.toHaveProperty("agenda");
    expect((await request(PLAYER, "GET", "")).json().data).toHaveLength(1);

    expect((await answer(PLAYER, invited, "YES")).json()).toMatchObject({ userId: ID.player, response: "YES" });
    expect((await answer(OTHER, invited, "MAYBE")).statusCode).toBe(200);
    expect((await answer(PLAYER, invited, "NO")).json().response).toBe("NO");

    // Game master and editors who aren't invited don't answer; the draft takes none.
    expect((await answer(EDITOR, invited, "YES")).json().error.details).toEqual({ reason: "notParticipant" });
    expect((await answer(PLAYER, empty, "YES")).statusCode).toBe(404);

    const read = (await request(PLAYER, "GET", `/${draft.id}`)).json() as SessionBody;
    expect(read.ownResponse).toBe("NO");
    expect(read.answers.map((entry) => [entry.userId, entry.response]).sort()).toEqual([
      [ID.player, "NO"],
      [ID.other, "MAYBE"],
    ].sort());
  });

  it("writes one letter per participant with push and mail, once however often the job runs", async () => {
    await invite(await plan({ invitationMessage: "Bitte gebt Bescheid." }));

    await runDurableHandlers();
    await runDurableHandlers();

    const letters = await lettersOf(ID.player);
    expect(letters).toEqual([
      expect.objectContaining({
        kind: "SESSION_INVITATION",
        messageKey: "notifications.letters.sessionInvitation",
        params: expect.objectContaining({ campaignName: "Die Schatten von Elaria", number: 1, senderName: "Lea" }),
      }),
    ]);
    expect(await lettersOf(ID.gm)).toEqual([]);
    expect(pushed.map((entry) => entry.userId).sort()).toEqual([ID.player, ID.other].sort());
    expect(sent.map((mail) => mail.to).sort()).toEqual([`${ID.player}@example.test`, `${ID.other}@example.test`].sort());
    expect(sent[0]?.subject).toContain("Einladung: Session 1");
    expect(sent[0]?.text).toContain("Bitte gebt Bescheid.");
  });

  it("leaves out mail the participant switched off, never the letter", async () => {
    const settings = await session.injectAs(PLAYER, {
      method: "PATCH",
      url: "/api/v1/me/settings",
      payload: { notificationChannels: { sessions: { email: false, push: true } } },
    });
    expect(settings.statusCode).toBe(200);

    await invite(await plan());
    await runDurableHandlers();

    expect(await lettersOf(ID.player)).toHaveLength(1);
    expect(sent.map((mail) => mail.to)).toEqual([`${ID.other}@example.test`]);
  });

  it("tells about a new date when asked, resets answers and invites those added", async () => {
    const invited = await invite(await plan({ participantIds: [ID.player] }));
    await answer(PLAYER, invited, "YES");
    await runDurableHandlers();
    await db.delete(eventOutbox);
    sent.length = 0;

    const moved = await update(invited, {
      startsAt: inDays(8),
      endsAt: inDays(8, 23),
      participantIds: [ID.player, ID.other],
      notice: { inform: true, resetResponses: true },
    });
    expect(moved.statusCode).toBe(200);
    expect((moved.json() as SessionBody).answers).toEqual([]);

    await runDurableHandlers();

    expect((await lettersOf(ID.player)).map((letter) => letter.kind).sort()).toEqual(["SESSION_INVITATION", "SESSION_RESCHEDULED"]);
    expect((await lettersOf(ID.player)).find((letter) => letter.kind === "SESSION_RESCHEDULED")?.params).toMatchObject({
      previousStartsAt: invited.startsAt,
      startsAt: (moved.json() as SessionBody).startsAt,
      responsesReset: true,
    });
    expect((await lettersOf(ID.other)).map((letter) => letter.kind)).toEqual(["SESSION_INVITATION"]);
    expect(sent.find((mail) => mail.to === `${ID.player}@example.test`)?.text).toContain("noch einmal Bescheid");

    // Without a notice nobody is told and the answers stay.
    await answer(PLAYER, invited, "YES");
    await db.delete(eventOutbox);
    const quiet = await update(moved.json() as SessionBody, { place: "Bei Tom" });
    expect((quiet.json() as SessionBody).answers).toHaveLength(1);
    expect(await db.select().from(eventOutbox)).toEqual([]);

    // Removing a participant forgets their answer and hides the session from them.
    const narrowed = await update(quiet.json() as SessionBody, { participantIds: [ID.other] });
    expect((narrowed.json() as SessionBody).answers).toEqual([]);
    expect((await request(PLAYER, "GET", `/${invited.id}`)).statusCode).toBe(404);
  });

  it("calls a session off for good and tells the invited", async () => {
    const invited = await invite(await plan());
    await runDurableHandlers();
    await db.delete(eventOutbox);

    const cancelled = await request(GM, "POST", `/${invited.id}/cancel`, { expectedVersion: invited.version });
    expect(cancelled.json()).toMatchObject({ state: "CANCELLED" });
    await runDurableHandlers();

    expect((await lettersOf(ID.other)).map((letter) => letter.kind).sort()).toEqual(["SESSION_CANCELLED", "SESSION_INVITATION"]);
    expect((await answer(PLAYER, invited, "YES")).json().error.details).toEqual({ reason: "cancelled" });
    expect((await update(cancelled.json() as SessionBody, { place: "Anderswo" })).json().error.details).toEqual({
      reason: "cancelled",
    });
    // Players still see that it was called off.
    expect((await request(PLAYER, "GET", `/${invited.id}`)).json()).toMatchObject({ state: "CANCELLED" });

    // A draft is called off without telling anybody.
    const draft = await plan();
    await db.delete(eventOutbox);
    expect((await request(GM, "POST", `/${draft.id}/cancel`, { expectedVersion: draft.version })).statusCode).toBe(200);
    expect(await db.select().from(eventOutbox)).toEqual([]);
    // Its participants were never invited, so it stays hidden from them.
    expect((await request(PLAYER, "GET", `/${draft.id}`)).statusCode).toBe(404);
    expect((await request(PLAYER, "GET", "")).json().data.map((row: SessionBody) => row.id)).toEqual([invited.id]);
  });

  it("archives and restores, hiding the session from players meanwhile", async () => {
    const invited = await invite(await plan());

    const archived = await request(GM, "DELETE", `/${invited.id}?expectedAssetVersion=${invited.assetVersion}`);
    expect(archived.statusCode).toBe(200);
    expect((await request(PLAYER, "GET", "")).json()).toEqual({ data: [] });
    expect((await request(GM, "GET", "?archived=true")).json().data).toHaveLength(1);

    const restored = await request(GM, "POST", `/${invited.id}/restore`, {
      expectedAssetVersion: (archived.json() as SessionBody).assetVersion,
    });
    expect(restored.statusCode).toBe(200);
    expect((await request(PLAYER, "GET", "")).json().data).toHaveLength(1);
  });
  describe("reminders and calendar", () => {
    const runReminders = async (now = new Date()) => {
      const task = appContainerOf(session.app).schedules.list().find((entry) => entry.name === "sessions.reminders");
      await task?.run(now);
    };

    /**
     * Pretends the invitation went out two hours ago (the worker leaves fresh ones alone). Written past
     * the history, so a later change writes the tracked value back: call it again after one.
     */
    const invitedEarlier = (record: SessionBody) =>
      db.update(sessions).set({ invitedAt: new Date(Date.now() - 2 * HOUR) }).where(eq(sessions.id, record.id));

    const remindersIn = async () =>
      (await db.select().from(eventOutbox)).filter((row) => row.name === "sessions.session.reminded");

    it("reminds those who said yes a day before, once per time, again after a move", async () => {
      const invited = await invite(await plan({ startsAt: inHours(20), endsAt: inHours(23) }));
      await answer(PLAYER, invited, "YES");
      await answer(OTHER, invited, "NO");

      // Just invited: the invitation was the news.
      await runReminders();
      expect(await remindersIn()).toEqual([]);

      await invitedEarlier(invited);
      await runReminders();
      await runReminders();
      expect((await remindersIn()).map((row) => row.payload)).toEqual([
        { sessionId: invited.id, userIds: [ID.player], reminder: "START" },
      ]);

      await db.delete(eventOutbox);
      sent.length = 0;
      const current = (await request(GM, "GET", `/${invited.id}`)).json() as SessionBody;
      expect((await update(current, { startsAt: inHours(22), endsAt: inHours(25) })).statusCode).toBe(200);
      await invitedEarlier(invited);
      await runReminders();
      expect(await remindersIn()).toHaveLength(1);

      await runDurableHandlers();
      expect((await lettersOf(ID.player)).map((letter) => letter.kind)).toContain("SESSION_REMINDER");
      expect(await lettersOf(ID.other)).toEqual([]);
      expect(sent.map((mail) => mail.to)).toEqual([`${ID.player}@example.test`]);
      expect(sent[0]?.subject).toContain("Erinnerung");
    });

    it("reminds open participants a day before the answers are due, and leaves those who answered meanwhile", async () => {
      const invited = await invite(await plan({ replyBy: inHours(10) }));
      await answer(OTHER, invited, "MAYBE");
      await invitedEarlier(invited);

      await runReminders();
      expect((await remindersIn()).map((row) => row.payload)).toEqual([
        { sessionId: invited.id, userIds: [ID.player], reminder: "ANSWER" },
      ]);

      // The player answers before the job runs: the letter stays away.
      await answer(PLAYER, invited, "YES");
      await runDurableHandlers();
      expect((await lettersOf(ID.player)).map((letter) => letter.kind)).toEqual(["SESSION_INVITATION"]);
    });

    it("lets game master and editors remind the open ones by hand", async () => {
      const draft = await plan();
      expect((await request(GM, "POST", `/${draft.id}/remind`)).json().error.details).toEqual({ reason: "notInvited" });

      const invited = await invite(draft);
      await answer(PLAYER, invited, "YES");
      await db.delete(eventOutbox);

      const reminded = await request(EDITOR, "POST", `/${invited.id}/remind`);
      expect(reminded.json()).toEqual({ userIds: [ID.other] });
      expect((await remindersIn()).map((row) => row.actorId)).toEqual([ID.editor]);
      expect((await request(PLAYER, "POST", `/${invited.id}/remind`)).statusCode).toBe(403);

      await runDurableHandlers();
      expect((await lettersOf(ID.other)).map((letter) => letter.messageKey)).toEqual([
        "notifications.letters.sessionAnswerReminder",
      ]);

      await answer(OTHER, invited, "NO");
      expect((await request(GM, "POST", `/${invited.id}/remind`)).json().error.details).toEqual({ reason: "noneOpen" });
    });

    it("hands every reader the session as calendar file and mails it along", async () => {
      const invited = await invite(await plan({ place: "Bei Tom; Keller", announcement: "Bringt Würfel mit." }));

      const forPlayer = await request(PLAYER, "GET", `/${invited.id}/calendar`);
      expect(forPlayer.statusCode).toBe(200);
      expect(forPlayer.headers["content-type"]).toContain("text/calendar");
      expect(forPlayer.headers["content-disposition"]).toBe('attachment; filename="session-1.ics"');
      const ics = forPlayer.body.replace(/\r\n /g, "");
      expect(ics).toContain(`UID:${invited.id}@sessions.questaria`);
      expect(ics).toContain("METHOD:PUBLISH");
      expect(ics).toContain("SUMMARY:Session 1: Das Siegel von Rabenhöhe · Die Schatten von Elaria");
      expect(ics).toContain("LOCATION:Bei Tom\\; Keller");
      expect(ics).toContain("/spiel/sessions/");
      expect(ics).not.toContain("Spoiler");

      const draft = await plan();
      expect((await request(PLAYER, "GET", `/${draft.id}/calendar`)).statusCode).toBe(404);

      await runDurableHandlers();
      const attachment = sent[0]?.attachments?.[0];
      expect(attachment).toMatchObject({ filename: "session-1.ics", contentType: expect.stringContaining("method=PUBLISH") });

      await db.delete(eventOutbox);
      sent.length = 0;
      await request(GM, "POST", `/${invited.id}/cancel`, { expectedVersion: invited.version });
      await runDurableHandlers();
      expect(sent[0]?.attachments?.[0]?.content).toContain("STATUS:CANCELLED");
      expect((await request(PLAYER, "GET", `/${invited.id}/calendar`)).body).toContain("STATUS:CANCELLED");
    });
  });

  describe("closing", () => {
    /** Moves the start of a session into the past (written past the history, like a session that took place). */
    const startedEarlier = (record: SessionBody) =>
      db
        .update(sessions)
        .set({ startsAt: new Date(Date.now() - 4 * HOUR), endsAt: new Date(Date.now() - HOUR), replyBy: null })
        .where(eq(sessions.id, record.id));

    const close = (record: SessionBody, payload: Record<string, unknown> = {}, as: TestActor = GM) =>
      request(as, "POST", `/${record.id}/close`, {
        expectedVersion: record.version,
        attendeeIds: [ID.player],
        playedMinutes: 210,
        recap: "Die Gruppe fand das **Siegel**.",
        protocol: "## Ablauf\nKampf in der Krypta.",
        ...payload,
      });

    it("closes a session that took place, and shows players the protocol only once shared", async () => {
      const invited = await invite(await plan());

      const early = await close(invited);
      expect({ status: early.statusCode, reason: early.json().error.details.reason }).toEqual({ status: 409, reason: "notStarted" });

      await startedEarlier(invited);
      expect((await close(invited, {}, PLAYER)).statusCode).toBe(403);
      expect((await close(invited, { attendeeIds: [ID.stranger] })).json().error.details.reason).toBe("notMember");

      const closed = await close(invited);
      expect(closed.statusCode).toBe(200);
      const played = closed.json();
      expect(played).toMatchObject({
        state: "PLAYED",
        playedMinutes: 210,
        attendeeIds: [ID.player],
        protocolShared: false,
        played: { minutes: 210, attendeeIds: [ID.player] },
      });
      expect(played.played.recapHtml).toContain("<strong>Siegel</strong>");
      expect(played.played.protocolHtml).toContain("<h2>Ablauf</h2>");
      expect(typeof played.playedAt).toBe("string");

      const again = await close(played);
      expect(again.json().error.details.reason).toBe("played");
      expect((await request(GM, "POST", `/${invited.id}/cancel`, { expectedVersion: played.version })).json().error.details.reason).toBe("played");
      expect((await answer(PLAYER, played, "NO")).json().error.details.reason).toBe("notInvited");

      const hidden = (await request(PLAYER, "GET", `/${invited.id}`)).json();
      expect(hidden).toMatchObject({ view: "PLAYER", state: "PLAYED", played: null });
      expect(JSON.stringify(hidden)).not.toContain("Krypta");
      expect((await request(PLAYER, "GET", "")).json().data[0]).toMatchObject({ state: "PLAYED", played: null });

      const shared = await update(played, { protocolShared: true, recap: "Das Siegel ist gefunden." });
      expect(shared.statusCode).toBe(200);
      const read = (await request(PLAYER, "GET", `/${invited.id}`)).json();
      expect(read.played).toMatchObject({ minutes: 210, attendeeIds: [ID.player] });
      expect(read.played.protocolHtml).toContain("Krypta");
      expect((await request(PLAYER, "GET", "")).json().data[0].played.recapHtml).toContain("Das Siegel ist gefunden.");
    });

    it("closes a draft that was never invited, and keeps protocol fields for played sessions", async () => {
      const draft = await plan({ participantIds: [ID.other] });

      expect((await update(draft, { recap: "Zu früh." })).json().error.details.reason).toBe("notPlayed");

      await startedEarlier(draft);
      const closed = await close(draft, { attendeeIds: [ID.player, ID.other], playedMinutes: null, recap: undefined, protocol: undefined });
      expect(closed.statusCode).toBe(200);
      expect(closed.json()).toMatchObject({ state: "PLAYED", playedMinutes: null, recap: "", protocol: "", attendeeIds: [ID.player, ID.other] });

      // Never invited: only those who were there read it, not every participant of the draft.
      expect((await request(PLAYER, "GET", `/${draft.id}`)).json()).toMatchObject({ state: "PLAYED" });
      const narrowed = await update(closed.json() as SessionBody, { attendeeIds: [ID.player] });
      expect(narrowed.statusCode).toBe(200);
      expect((await request(OTHER, "GET", `/${draft.id}`)).statusCode).toBe(404);
    });
  });
});
