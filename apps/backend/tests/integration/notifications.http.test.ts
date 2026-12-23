import { eq } from "drizzle-orm";

import { createDrizzleDb, createPgPool } from "#core/db/pool";
import { campaignInvitations, campaignMemberships, campaigns, eventOutbox, notifications, rulesets, users } from "#core/db/schema";
import type { DomainEvent } from "#core/events/DomainEvent";
import type { EmailMessage } from "#core/email/port";
import type { PushMessage } from "#core/push/index";
import { appContainerOf } from "#src/app";
import {
  ADMIN_MESSAGE_SENT_EVENT,
  type AdminMessageSentEvent,
} from "#src/modules/notifications/events/AdminMessageEvents";
import { NOTIFICATIONS_MODULE_DEPENDENCIES, type NotificationsModuleDependencies } from "#src/modules/notifications/index";
import { buildTestApp, type TestActor } from "#test/helpers/buildTestApp";
import { fillCampaignsButOne } from "#test/helpers/plans";

const TEST_DB_URL =
  process.env.TEST_DATABASE_URL ??
  "postgres://postgres:postgres@127.0.0.1:5321/dnd_campaign_manager_test";

const ID = {
  ruleset: "10000000-0000-4000-8000-000000004001",
  gm: "a0000000-0000-4000-8000-000000004001",
  player: "a0000000-0000-4000-8000-000000004002",
  outsider: "a0000000-0000-4000-8000-000000004003",
  campaign: "c0000000-0000-4000-8000-000000004001",
  otherCampaign: "c0000000-0000-4000-8000-000000004002",
} as const;

const GM: TestActor = { actorId: ID.gm, systemRole: "USER" };
const PLAYER: TestActor = { actorId: ID.player, systemRole: "USER" };
const OUTSIDER: TestActor = { actorId: ID.outsider, systemRole: "USER" };

const PLAYER_EMAIL = "player@example.test";
const PLAYER_TAG = "jonas#000002";

describe("letters over HTTP", () => {
  const pool = createPgPool(TEST_DB_URL);
  const db = createDrizzleDb(pool);
  const sent: EmailMessage[] = [];
  const pushed: Array<{ userId: string } & PushMessage> = [];
  const { app, injectAs } = buildTestApp({
    publicPorts: {
      emailPort: {
        async send(message) {
          sent.push(message);
        },
      },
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
  const chooseSettings = (actor: TestActor, settings: object) =>
    injectAs(actor, { method: "PATCH", url: "/api/v1/me/settings", payload: settings });

  const invite = (body: object) =>
    injectAs(GM, { method: "POST", url: `/api/v1/campaigns/${ID.campaign}/invitations`, payload: body });
  const tokenOf = (message: EmailMessage | undefined) =>
    /#token=([A-Za-z0-9_-]+)/.exec(message?.text ?? "")?.[1] ?? "";
  const lettersOf = async (actor: TestActor, tab = "current") =>
    (await injectAs(actor, { method: "GET", url: `/api/v1/me/notifications?tab=${tab}` })).json().data;
  const unreadOf = async (actor: TestActor) =>
    (await injectAs(actor, { method: "GET", url: "/api/v1/me/notifications/unread-count" })).json().unread;

  /** What the worker does: every reported event to each of its durable handlers. */
  async function runDurableHandlers(): Promise<void> {
    const bus = appContainerOf(app).ports.eventBus;
    const rows = await db.select().from(eventOutbox);

    for (const row of rows) {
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

  beforeAll(async () => {
    await app.ready();
  });

  beforeEach(async () => {
    sent.length = 0;
    pushed.length = 0;
    await db.insert(rulesets).values({
      id: ID.ruleset,
      code: "DND_5E_IT_LETTERS",
      name: "Ruleset",
      description: null,
      status: "ACTIVE",
      editionYear: 2024,
      sourceReference: {},
      licenseCode: "TEST",
      attribution: null,
    });
    await db.insert(users).values([
      { id: ID.gm, email: "gm@example.test", displayName: "Mira Falkenstein", userTag: "mira#000001", status: "ACTIVE", emailVerifiedAt: new Date() },
      { id: ID.player, email: PLAYER_EMAIL, displayName: "Jonas Weber", userTag: PLAYER_TAG, status: "ACTIVE", emailVerifiedAt: new Date() },
      { id: ID.outsider, email: "outsider@example.test", displayName: "Somebody", userTag: "other#000003", status: "ACTIVE", emailVerifiedAt: new Date() },
    ]);
    await db.insert(campaigns).values({
      id: ID.campaign,
      ownerUserId: ID.gm,
      rulesetId: ID.ruleset,
      name: "North Reach",
      slug: "north-reach",
      status: "ACTIVE",
      createdBy: ID.gm,
    });
    await db.insert(campaignMemberships).values({ campaignId: ID.campaign, userId: ID.gm, role: "EDITOR", createdBy: ID.gm });
  });

  afterAll(async () => {
    await app.close();
    await pool.end();
  });

  it("closes the invitations of a campaign that was archived: no accepting, the link says why, the letter goes", async () => {
    const created = await invite({ userTag: PLAYER_TAG, role: "PLAYER" });
    const token = tokenOf(sent[0]);
    await runDurableHandlers();
    expect(await lettersOf(PLAYER)).toHaveLength(1);

    expect((await injectAs(GM, { method: "DELETE", url: `/api/v1/campaigns/${ID.campaign}` })).statusCode).toBe(204);

    // Before the worker ran: refused because the campaign is read-only, and the link says so.
    for (const action of ["accept", "decline"]) {
      const response = await injectAs(PLAYER, { method: "POST", url: `/api/v1/me/invitations/${created.json().id}/${action}` });
      expect([action, response.statusCode, response.json().error.details]).toEqual([action, 409, { reason: "campaignReadOnly" }]);
    }
    const preview = await app.inject({ method: "POST", url: "/api/v1/invitations/preview", payload: { token } });
    expect(preview.json()).toEqual({ state: "closed", reason: "campaignReadOnly" });
    expect((await injectAs(PLAYER, { method: "GET", url: "/api/v1/me/invitations" })).json().data).toEqual([]);

    // The worker takes the invitation back for good and deletes its letter.
    await runDurableHandlers();
    await runDurableHandlers();
    expect(await lettersOf(PLAYER)).toEqual([]);
    const [row] = await db.select().from(campaignInvitations).where(eq(campaignInvitations.id, created.json().id));
    expect(row).toMatchObject({ status: "REVOKED", updatedBy: ID.gm });
  });

  it("closes the invitations of a campaign the plan makes read-only, once the owner keeps another", async () => {
    await fillCampaignsButOne(db, ID.gm, ID.ruleset);
    await db.insert(campaigns).values({
      id: ID.otherCampaign,
      ownerUserId: ID.gm,
      rulesetId: ID.ruleset,
      name: "South Reach",
      slug: "south-reach",
      status: "ACTIVE",
      createdBy: ID.gm,
    });
    await db.insert(campaignMemberships).values({ campaignId: ID.otherCampaign, userId: ID.gm, role: "EDITOR", createdBy: ID.gm });
    const created = await invite({ userTag: PLAYER_TAG, role: "PLAYER" });
    await runDurableHandlers();
    expect(await lettersOf(PLAYER)).toHaveLength(1);

    // One campaign more than Free keeps writable: the owner keeps the other one.
    const kept = await injectAs(GM, { method: "PUT", url: "/api/v1/me/writable-campaigns", payload: { campaignIds: [ID.otherCampaign] } });
    expect(kept.statusCode).toBe(200);

    expect(await lettersOf(PLAYER)).toEqual([]);
    const [row] = await db.select().from(campaignInvitations).where(eq(campaignInvitations.id, created.json().id));
    expect(row?.status).toBe("REVOKED");
  });

  it("sends the invited account a letter besides the mail, once, through the outbox", async () => {
    const created = await invite({ userTag: PLAYER_TAG, role: "PLAYER" });
    expect(created.statusCode).toBe(201);
    expect(sent).toHaveLength(1);

    // The letter waits for the worker.
    expect(await lettersOf(PLAYER)).toEqual([]);
    await runDurableHandlers();
    await runDurableHandlers();

    expect(await lettersOf(PLAYER)).toEqual([
      expect.objectContaining({
        kind: "CAMPAIGN_INVITATION",
        campaignId: ID.campaign,
        messageKey: "notifications.letters.campaignInvitation",
        params: { campaignName: "North Reach", invitedByName: "Mira Falkenstein", role: "PLAYER" },
        subjectId: created.json().id,
        readAt: null,
        archivedAt: null,
      }),
    ]);
    expect(await unreadOf(PLAYER)).toBe(1);
    expect(await lettersOf(OUTSIDER)).toEqual([]);
  });

  it("pushes the letter to the account's devices in its language, once", async () => {
    expect((await chooseSettings(PLAYER, { locale: "en" })).statusCode).toBe(200);
    await invite({ userTag: PLAYER_TAG, role: "EDITOR" });
    await runDurableHandlers();
    await runDurableHandlers();

    expect(pushed).toEqual([
      {
        userId: ID.player,
        title: "Invitation to the campaign “North Reach”",
        body: "Mira Falkenstein invites you as editor.",
        deepLink: "http://app.localhost:5300/konto/postfach",
      },
    ]);
    // The mail follows the same language.
    expect(sent[0]?.subject).toBe("Mira Falkenstein invites you to the campaign “North Reach”");
    expect(sent[0]?.html).toContain('lang="en"');
  });

  it("leaves out mail and push the account switched off, but never the letter", async () => {
    const settings = await chooseSettings(PLAYER, {
      notificationChannels: {
        campaignInvitation: { email: false, push: false },
        campaignDeleted: { email: true, push: true },
      },
    });
    expect(settings.json().settings.notificationChannels).toEqual({
      campaignInvitation: { email: false, push: false },
      campaignDeleted: { email: true, push: true },
      sessions: { email: true, push: true },
      reputationTierChanged: { push: true },
      marketplace: { email: true, push: true },
      adminMessages: { push: true },
    });

    expect((await invite({ userTag: PLAYER_TAG, role: "PLAYER" })).statusCode).toBe(201);
    // An invitation by address always goes out by mail: nobody may learn whether it has an account.
    await invite({ email: "stranger@example.test", role: "PLAYER" });
    await runDurableHandlers();

    expect(sent.map((message) => message.to)).toEqual(["stranger@example.test"]);
    expect(pushed).toEqual([]);
    expect(await lettersOf(PLAYER)).toHaveLength(1);
  });

  it("hands each account a push token for its own devices only", async () => {
    const response = await injectAs(PLAYER, { method: "GET", url: "/api/v1/me/notifications/push-token" });

    expect(response.statusCode).toBe(200);
    expect(response.headers["cache-control"]).toBe("private, no-store");
    expect(response.json()).toEqual({ token: `beams-token-for-${ID.player}` });
  });

  it("writes a letter to the account with the invited, verified address, and none without one", async () => {
    await invite({ email: PLAYER_EMAIL, role: "EDITOR" });
    await invite({ email: "nobody@example.test", role: "PLAYER" });
    await db.update(users).set({ emailVerifiedAt: null }).where(eq(users.id, ID.outsider));
    await invite({ email: "outsider@example.test", role: "PLAYER" });
    await runDurableHandlers();

    expect(await lettersOf(PLAYER)).toEqual([
      expect.objectContaining({ params: expect.objectContaining({ role: "EDITOR" }) }),
    ]);
    expect(await lettersOf(OUTSIDER)).toEqual([]);
    expect(await db.select().from(notifications)).toHaveLength(1);
  });

  it("brings an invitation by email as a letter once an account gets that address, one per invitation", async () => {
    await invite({ email: "newcomer@example.test", role: "PLAYER" });
    await runDurableHandlers();
    expect(await db.select().from(notifications)).toEqual([]);

    // The newcomer registers: the account gets the verified address and reports it.
    const newcomerId = "a0000000-0000-4000-8000-000000004009";
    await db.insert(users).values({ id: newcomerId, email: "newcomer@example.test", displayName: "Newcomer", userTag: "new#000009", status: "ACTIVE", emailVerifiedAt: new Date() });
    const bus = appContainerOf(app).ports.eventBus;
    const confirmed = (id: string) => ({
      id,
      name: "auth.account.addressConfirmed",
      occurredAt: new Date(),
      campaignId: null,
      actorId: newcomerId,
      payload: { userId: newcomerId },
    });
    await bus.record(db, [confirmed("e0000000-0000-4000-8000-000000004101")]);
    await runDurableHandlers();
    // Reported again (an address change later): still one letter for the invitation.
    await bus.record(db, [confirmed("e0000000-0000-4000-8000-000000004102")]);
    await runDurableHandlers();

    expect(await lettersOf({ actorId: newcomerId, systemRole: "USER" })).toEqual([
      expect.objectContaining({ kind: "CAMPAIGN_INVITATION", params: expect.objectContaining({ campaignName: "North Reach" }) }),
    ]);
  });

  it("writes no letter for an invitation taken back before the worker ran, or to a member", async () => {
    const takenBack = await invite({ userTag: PLAYER_TAG, role: "PLAYER" });
    await injectAs(GM, {
      method: "DELETE",
      url: `/api/v1/campaigns/${ID.campaign}/invitations/${takenBack.json().id}`,
    });
    await db.insert(campaignMemberships).values({ campaignId: ID.campaign, userId: ID.outsider, role: "PLAYER", createdBy: ID.gm });
    await invite({ email: "outsider@example.test", role: "EDITOR" });
    await runDurableHandlers();

    expect(await db.select().from(notifications)).toEqual([]);
  });

  it("accepting through the letter makes the mail's link lead to the campaign", async () => {
    const created = await invite({ userTag: PLAYER_TAG, role: "PLAYER" });
    await runDurableHandlers();
    const [letter] = await lettersOf(PLAYER);

    // The letter's buttons use the invitation routes.
    const accepted = await injectAs(PLAYER, { method: "POST", url: `/api/v1/me/invitations/${letter.subjectId}/accept` });
    expect(accepted.json()).toMatchObject({ campaignId: ID.campaign, alreadyMember: false });

    const viaMail = await injectAs(PLAYER, {
      method: "POST",
      url: "/api/v1/invitations/accept",
      payload: { token: tokenOf(sent[0]) },
    });
    expect(viaMail.statusCode).toBe(200);
    expect(viaMail.json()).toMatchObject({
      campaignId: ID.campaign,
      membershipId: accepted.json().membershipId,
      alreadyMember: true,
    });
    expect(letter.subjectId).toBe(created.json().id);
  });

  it("marks every unread letter of the account read at once, nobody else's", async () => {
    await invite({ userTag: PLAYER_TAG, role: "PLAYER" });
    await runDurableHandlers();
    const readAll = (actor: TestActor) => injectAs(actor, { method: "POST", url: "/api/v1/me/notifications/read" });

    expect((await readAll(OUTSIDER)).json()).toEqual({ unread: 0 });
    expect(await unreadOf(PLAYER)).toBe(1);
    expect((await readAll(PLAYER)).json()).toEqual({ unread: 0 });
    expect((await lettersOf(PLAYER))[0].readAt).toEqual(expect.any(String));
    expect(await unreadOf(PLAYER)).toBe(0);
  });

  it("reads, archives, restores and deletes only the own letters", async () => {
    await invite({ userTag: PLAYER_TAG, role: "PLAYER" });
    await runDurableHandlers();
    const [letter] = await lettersOf(PLAYER);
    const url = `/api/v1/me/notifications/${letter.id}`;

    for (const action of ["read", "archive", "restore"]) {
      expect((await injectAs(OUTSIDER, { method: "POST", url: `${url}/${action}` })).statusCode).toBe(404);
    }
    expect((await injectAs(OUTSIDER, { method: "DELETE", url })).statusCode).toBe(404);

    const read = await injectAs(PLAYER, { method: "POST", url: `${url}/read` });
    expect(read.json().readAt).toEqual(expect.any(String));
    expect(await unreadOf(PLAYER)).toBe(0);
    // Reading again keeps the first time.
    expect((await injectAs(PLAYER, { method: "POST", url: `${url}/read` })).json().readAt).toBe(read.json().readAt);

    await injectAs(PLAYER, { method: "POST", url: `${url}/archive` });
    expect(await lettersOf(PLAYER)).toEqual([]);
    expect(await lettersOf(PLAYER, "archive")).toEqual([expect.objectContaining({ id: letter.id })]);

    await injectAs(PLAYER, { method: "POST", url: `${url}/restore` });
    expect(await lettersOf(PLAYER)).toEqual([expect.objectContaining({ id: letter.id, archivedAt: null })]);

    expect((await injectAs(PLAYER, { method: "DELETE", url })).statusCode).toBe(204);
    expect(await lettersOf(PLAYER)).toEqual([]);
    expect((await injectAs(PLAYER, { method: "DELETE", url })).statusCode).toBe(404);
  });

  it("pages the letters newest first", async () => {
    await db.insert(notifications).values(
      [0, 1, 2].map((minute) => ({
        userId: ID.player,
        campaignId: ID.campaign,
        kind: "CAMPAIGN_INVITATION" as const,
        messageKey: "notifications.letters.campaignInvitation",
        params: { minute },
        subjectId: null,
        sourceEventId: `e0000000-0000-4000-8000-00000000400${minute}`,
        createdAt: new Date(Date.UTC(2026, 10, 28, 12, minute)),
      })),
    );

    const first = await injectAs(PLAYER, { method: "GET", url: "/api/v1/me/notifications?limit=2" });
    expect(first.json().data.map((letter: { params: { minute: number } }) => letter.params.minute)).toEqual([2, 1]);
    const next = first.json().pageInfo.nextCursor;
    const second = await injectAs(PLAYER, {
      method: "GET",
      url: `/api/v1/me/notifications?limit=2&cursor=${next}`,
    });
    expect(second.json().data.map((letter: { params: { minute: number } }) => letter.params.minute)).toEqual([0]);
    expect(second.json().pageInfo.nextCursor).toBeNull();
  });

  it("announces a letter of the Questaria team once and takes it back only while unread", async () => {
    const container = appContainerOf(app);
    const { service } = container.dependencies.require<NotificationsModuleDependencies>(NOTIFICATIONS_MODULE_DEPENDENCIES);
    const write = (sourceEventId: string) =>
      container.transactionManager.inTransaction(async (tx) => {
        const letter = await service.writeAdminLetter(tx, {
          userId: ID.player,
          subject: "Deine Meldung",
          body: "Danke für den Hinweis.\n\nWir haben das Paket gesperrt.",
          sourceEventId,
        });
        const event: AdminMessageSentEvent = {
          id: sourceEventId,
          name: ADMIN_MESSAGE_SENT_EVENT,
          occurredAt: new Date(),
          campaignId: null,
          actorId: ID.gm,
          payload: { notificationId: letter.id },
        };
        await container.ports.eventBus.record(tx, [event]);
        return letter;
      });

    const first = await write("e0000000-0000-4000-8000-000000004101");
    await runDurableHandlers();
    await runDurableHandlers();

    expect(await lettersOf(PLAYER)).toEqual([
      expect.objectContaining({
        kind: "ADMIN_MESSAGE",
        params: { subject: "Deine Meldung", body: "Danke für den Hinweis.\n\nWir haben das Paket gesperrt." },
      }),
    ]);
    expect(pushed).toEqual([expect.objectContaining({ userId: ID.player, title: "Nachricht vom Questaria-Team", body: "Deine Meldung" })]);
    expect(sent).toEqual([]);

    expect((await injectAs(PLAYER, { method: "POST", url: `/api/v1/me/notifications/${first.id}/read` })).statusCode).toBe(200);
    expect(await container.transactionManager.inTransaction((tx) => service.withdrawUnreadAdminLetter(tx, first.id))).toBeNull();

    const second = await write("e0000000-0000-4000-8000-000000004102");
    const withdrawn = await container.transactionManager.inTransaction((tx) => service.withdrawUnreadAdminLetter(tx, second.id));
    expect(withdrawn?.id).toBe(second.id);
    await runDurableHandlers();
    expect((await lettersOf(PLAYER)).map((letter: { id: string }) => letter.id)).toEqual([first.id]);
  });
});
