import { randomUUID } from "node:crypto";

import { eq } from "drizzle-orm";

import { createDrizzleDb, createPgPool } from "#core/db/pool";
import { entityChangeEvents, users } from "#core/db/schema";
import type { EmailMessage } from "#core/email/port";
import { appContainerOf } from "#src/app";
import { ACCOUNT_LOCKED_EVENT, type AccountLockedEvent } from "#src/modules/users/events/AccountLockEvents";
import { buildTestApp } from "#test/helpers/buildTestApp";
import { runDurableHandlers } from "#test/helpers/durableHandlers";
import { createUserFactory } from "#test/helpers/factories";

const TEST_DB_URL =
  process.env.TEST_DATABASE_URL ??
  "postgres://postgres:postgres@127.0.0.1:5321/dnd_campaign_manager_test";
const DAY_MS = 24 * 60 * 60 * 1000;

describe("account locks", () => {
  const pool = createPgPool(TEST_DB_URL);
  const db = createDrizzleDb(pool);
  const sent: EmailMessage[] = [];
  let session: ReturnType<typeof buildTestApp>;

  const runLocks = (now: Date) => {
    const task = appContainerOf(session.app).schedules.list().find((entry) => entry.name === "accounts.locks");
    if (!task) throw new Error("accounts.locks is not registered");
    return task.run(now);
  };
  const lockedAccount = async (lockedUntil: Date | null, extra: Partial<typeof users.$inferInsert> = {}) => {
    const user = createUserFactory({ status: "LOCKED", displayName: "Test Gesperrt" });
    await db.insert(users).values({
      ...user,
      clerkUserId: `user_${user.id.slice(0, 8)}`,
      emailVerifiedAt: new Date(),
      lockedUntil,
      lockReason: "Fremde Bilder ohne Erlaubnis",
      lockGround: "TERMS",
      lockReported: true,
      ...extra,
    });
    return user;
  };
  const accountOf = async (id: string) => (await db.select().from(users).where(eq(users.id, id)))[0];
  const recordLocked = async (userId: string) => {
    const event: AccountLockedEvent = {
      id: randomUUID(),
      name: ACCOUNT_LOCKED_EVENT,
      occurredAt: new Date(),
      campaignId: null,
      actorId: null,
      payload: { userId },
    };
    await appContainerOf(session.app).ports.eventBus.record(db, [event]);
  };

  beforeAll(async () => {
    session = buildTestApp({
      publicPorts: {
        emailPort: {
          async send(message) {
            sent.push(message);
          },
        },
      },
    });
    await session.app.ready();
  });

  beforeEach(() => {
    sent.length = 0;
    session.identity.calls.length = 0;
  });

  afterAll(async () => {
    await session.app.close();
    await pool.end();
  });

  it("mails a locked account the statement of reasons", async () => {
    const until = new Date(Date.now() + 90 * DAY_MS);
    const timed = await lockedAccount(until);
    const forGood = await lockedAccount(null, { lockGround: "LAW", lockReported: false, displayName: "Test Dauerhaft" });
    await recordLocked(timed.id);
    await recordLocked(forGood.id);
    await runDurableHandlers(session.app, db);

    const timedMail = sent.find((message) => message.to === timed.email);
    expect(timedMail).toMatchObject({ purpose: "account.locked", subject: "Dein Questaria-Konto ist gesperrt" });
    expect(timedMail?.text).toContain("Begründung: Fremde Bilder ohne Erlaubnis");
    expect(timedMail?.text).toContain("Grundlage der Sperre sind unsere Nutzungsbedingungen");
    expect(timedMail?.text).toContain("Anlass war eine Meldung");
    expect(timedMail?.text).toContain("innerhalb von sechs Monaten an info@questaria.de widersprechen");
    expect(timedMail?.text).toMatch(/Konto bei Questaria bis \d/);

    const forGoodMail = sent.find((message) => message.to === forGood.email);
    expect(forGoodMail?.text).toContain("dauerhaft gesperrt");
    expect(forGoodMail?.text).toContain("rechtswidrig");
    expect(forGoodMail?.text).toContain("ohne Meldung");
  });

  it("sends nothing about a lock lifted before the mail went, or to an unconfirmed address", async () => {
    const lifted = await lockedAccount(null);
    const unconfirmed = await lockedAccount(null, { emailVerifiedAt: null });
    await db.update(users).set({ status: "ACTIVE" }).where(eq(users.id, lifted.id));
    await recordLocked(lifted.id);
    await recordLocked(unconfirmed.id);
    await runDurableHandlers(session.app, db);
    expect(sent).toEqual([]);
  });

  it("lifts locks whose time ran out, at Clerk too, and tells the account", async () => {
    const now = new Date();
    const due = await lockedAccount(new Date(now.getTime() - 1000));
    const later = await lockedAccount(new Date(now.getTime() + DAY_MS));
    const forGood = await lockedAccount(null);

    await runLocks(now);

    expect(await accountOf(due.id)).toMatchObject({
      status: "ACTIVE",
      lockedUntil: null,
      lockReason: null,
      lockGround: null,
      lockReported: null,
    });
    expect((await accountOf(later.id))?.status).toBe("LOCKED");
    expect((await accountOf(forGood.id))?.status).toBe("LOCKED");
    expect(session.identity.calls).toEqual([{ action: "unlock", externalUserId: `user_${due.id.slice(0, 8)}` }]);
    const history = await db.select().from(entityChangeEvents).where(eq(entityChangeEvents.entityId, due.id));
    expect(history.filter((row) => row.action === "user.unlock")).toEqual([expect.objectContaining({ actorId: null })]);

    await runDurableHandlers(session.app, db);
    expect(sent.map((message) => [message.to, message.purpose])).toEqual([[due.email, "account.unlocked"]]);
    expect(sent[0]?.text).toContain("Die Sperre deines Kontos bei Questaria ist abgelaufen");

    await runLocks(new Date(now.getTime() + 1000));
    expect(session.identity.calls).toHaveLength(1);
  });
});
