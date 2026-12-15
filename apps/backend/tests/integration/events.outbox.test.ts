import { randomUUID } from "node:crypto";
import { setTimeout as sleep } from "node:timers/promises";

import { eq, isNotNull } from "drizzle-orm";

import { createDrizzleDb, createPgPool, createTransactionManager } from "#core/db/pool";
import { eventOutbox } from "#core/db/schema";
import { AbstractEventHandler } from "#core/events/AbstractEventHandler";
import type { DomainEvent } from "#core/events/DomainEvent";
import { EventHandler } from "#core/events/EventHandler";
import { InProcessEventBus } from "#core/events/EventBus";
import {
  OUTBOX_RETENTION_MS,
  eventQueue,
  pruneOutbox,
  relayOutbox,
  startEventWorker,
} from "#core/events/jobs";
import { OutboxSignal } from "#core/events/outboxSignal";
import { createRedisClient } from "#core/redis/client";
import { HistoryRepository } from "#src/modules/history/domain/repository/HistoryRepository";
import { HistoryService } from "#src/modules/history/service/HistoryService";
import { RulesetRepository } from "#src/modules/ruleset/domain/repository/RulesetRepository";
import { trackedRuleset } from "#src/modules/ruleset/history/TrackedRuleset";
import { RulesetService } from "#src/modules/ruleset/service/RulesetService";
import { CreateRulesetUseCase } from "#src/modules/ruleset/useCase/CreateRulesetUseCase";
import { silentLogger } from "#test/helpers/logCapture";
import { TEST_REDIS_URL, closeTestRedis, createTestRedis } from "#test/helpers/testRedis";

const ADMIN = { actorId: "a0000000-0000-4000-8000-000000000001", systemRole: "ADMIN" } as const;

function rulesetInput(code: string, spellSlots = [{ casterLevel: 1, slotLevel: 1, slotCount: 2 }]) {
  return {
    code,
    name: `Ruleset ${code}`,
    description: null,
    editionYear: 2024,
    sourceReference: { source: "integration" },
    licenseCode: "OUTBOX",
    attribution: null,
    levelProgressions: Array.from({ length: 20 }, (_, index) => ({
      characterLevel: index + 1,
      proficiencyBonus: Math.floor(index / 4) + 2,
      experienceThreshold: index * 1000,
    })),
    spellSlotProgressions: spellSlots,
  };
}

describe("durable events through the outbox", () => {
  const testDatabaseUrl =
    process.env.TEST_DATABASE_URL ??
    "postgres://postgres:postgres@127.0.0.1:5321/dnd_campaign_manager_test";
  const pool = createPgPool(testDatabaseUrl);
  const db = createDrizzleDb(pool);
  const transactionManager = createTransactionManager(db);
  const handled: DomainEvent[] = [];

  @EventHandler("history.ruleset.changed", { durable: true })
  class CountRulesetChanges extends AbstractEventHandler {
    async handle(event: DomainEvent) {
      handled.push(event);
    }
  }

  const bus = new InProcessEventBus(silentLogger());
  bus.register(new CountRulesetChanges());

  const history = new HistoryService(
    db,
    transactionManager,
    new HistoryRepository(),
    silentLogger(),
    bus,
  );
  history.register(trackedRuleset);

  const createRuleset = new CreateRulesetUseCase(
    history,
    new RulesetService(db, transactionManager, new RulesetRepository()),
  );

  beforeEach(() => {
    handled.length = 0;
  });

  afterAll(async () => {
    await pool.end();
  });

  it("writes the event with the change and runs the handler only from the queue", async () => {
    await createRuleset.execute(ADMIN, rulesetInput("OUTBOX_WRITE"));

    const rows = await db.select().from(eventOutbox);

    expect(rows).toHaveLength(1);
    // The event itself; the worker decides which handlers run it.
    expect(rows[0]).toMatchObject({
      name: "history.ruleset.changed",
      handler: null,
      relayedAt: null,
      completedAt: null,
    });
    expect(rows[0]?.actorId).toBe(ADMIN.actorId);
    // The action that caused it, so the job's lines name it as their cause.
    expect(rows[0]?.actionId).toEqual(expect.any(String));
    // Durable handlers don't run right after the commit.
    expect(handled).toEqual([]);
  });

  it("writes nothing when the action rolls back", async () => {
    await expect(
      createRuleset.execute(
        ADMIN,
        rulesetInput("OUTBOX_ROLLBACK", [
          { casterLevel: 1, slotLevel: 1, slotCount: 2 },
          { casterLevel: 1, slotLevel: 1, slotCount: 3 },
        ]),
      ),
    ).rejects.toThrow();

    expect(await db.select().from(eventOutbox)).toEqual([]);
  });

  it("wakes the relay when an action writes to the outbox, not when it rolls back", async () => {
    const outboxSignal = new OutboxSignal(pool, silentLogger());
    const running = new AbortController().signal;

    outboxSignal.start();

    try {
      for (let i = 0; i < 100 && !outboxSignal.listening; i++) {
        await sleep(20);
      }

      expect(outboxSignal.listening).toBe(true);
      // Starting to listen counts as a wake-up: something may have been written before.
      await outboxSignal.wait(5_000, 5_000, running);

      const started = Date.now();
      const woken = outboxSignal.wait(5_000, 5_000, running);

      await createRuleset.execute(ADMIN, rulesetInput("OUTBOX_SIGNAL"));
      await woken;

      expect(Date.now() - started).toBeLessThan(4_000);

      // A rollback notifies nothing: the wait runs its full time.
      await expect(
        createRuleset.execute(
          ADMIN,
          rulesetInput("OUTBOX_SIGNAL_ROLLBACK", [
            { casterLevel: 1, slotLevel: 1, slotCount: 2 },
            { casterLevel: 1, slotLevel: 1, slotCount: 3 },
          ]),
        ),
      ).rejects.toThrow();

      const quiet = Date.now();

      await outboxSignal.wait(300, 300, running);

      expect(Date.now() - quiet).toBeGreaterThanOrEqual(250);
    } finally {
      await outboxSignal.close();
    }
  });

  it("relays the outbox into the queue, again when Redis lost the job, and handles it once", async () => {
    const redis = await createTestRedis("outbox-queue");
    const workerConnection = createRedisClient(TEST_REDIS_URL, silentLogger(), "outbox-worker", {
      blocking: true,
    });
    const queue = eventQueue(redis);
    const later = (minutes: number) => ({ now: new Date(Date.now() + minutes * 60_000) });
    let worker: ReturnType<typeof startEventWorker> | undefined;

    try {
      await createRuleset.execute(ADMIN, rulesetInput("OUTBOX_RELAY"));

      // The first round expands the event into a row per handler and relays that row.
      expect(await relayOutbox(db, bus, queue)).toBe(2);
      expect(await relayOutbox(db, bus, queue)).toBe(0);

      const [row] = await db.select().from(eventOutbox).where(isNotNull(eventOutbox.handler));
      expect(row).toMatchObject({ handler: "CountRulesetChanges", name: "history.ruleset.changed" });

      // Still open after a while: relayed again, but the job id keeps a second job out.
      expect(await relayOutbox(db, bus, queue, later(11))).toBe(1);
      expect(await queue.getJobCounts("waiting")).toEqual({ waiting: 1 });

      // Redis lost its jobs (no disk in the cluster): the open row brings the job back.
      await queue.obliterate({ force: true });
      expect(await relayOutbox(db, bus, queue, later(22))).toBe(1);
      expect(await queue.getJobCounts("waiting")).toEqual({ waiting: 1 });

      worker = startEventWorker({ connection: workerConnection, db, bus, logger: silentLogger() });

      const completedAt = async () => {
        const [current] = await db.select().from(eventOutbox).where(eq(eventOutbox.id, row!.id));
        return current?.completedAt ?? null;
      };

      for (let i = 0; i < 100 && !(await completedAt()); i++) {
        await sleep(50);
      }

      expect(await completedAt()).toBeInstanceOf(Date);
      expect(handled.map((event) => event.id)).toEqual([row?.eventId]);
      expect(handled[0]?.occurredAt).toBeInstanceOf(Date);
      expect(handled[0]?.actionId).toBe(row?.actionId);
      expect(handled[0]?.actionId).toEqual(expect.any(String));

      // A finished row is never relayed again, and goes after the retention.
      expect(await relayOutbox(db, bus, queue, later(60))).toBe(0);
      expect(await pruneOutbox(db)).toBe(0);
      // The event row and the handler row.
      expect(await pruneOutbox(db, new Date(Date.now() + OUTBOX_RETENTION_MS + 1000))).toBe(2);
    } finally {
      await worker?.close();
      await queue.close();
      await closeTestRedis(workerConnection);
      await closeTestRedis(redis);
    }
  });

  it("expands events reported from outside the app, also ones no handler waits for", async () => {
    const redis = await createTestRedis("outbox-reported");
    const queue = eventQueue(redis);
    const report = (name: string) => ({
      eventId: randomUUID(),
      name,
      campaignId: null,
      actorId: null,
      occurredAt: new Date(),
      payload: { source: "admin-website" },
    });

    try {
      // How the admin website reports: the event only, through the same database.
      await db.insert(eventOutbox).values([report("history.ruleset.changed"), report("system.notice.published")]);

      expect(await relayOutbox(db, bus, queue)).toBe(3);
      expect(await queue.getJobCounts("waiting")).toEqual({ waiting: 1 });

      const rows = await db.select().from(eventOutbox);
      expect(rows.filter((row) => row.handler === null).every((row) => row.completedAt)).toBe(true);
      expect(rows.filter((row) => row.handler !== null)).toHaveLength(1);
    } finally {
      await queue.close();
      await closeTestRedis(redis);
    }
  });
});
