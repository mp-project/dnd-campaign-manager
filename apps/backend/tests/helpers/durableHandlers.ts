import type { FastifyInstance } from "fastify";

import type { AppDatabase } from "#core/db/pool";
import { eventOutbox } from "#core/db/schema";
import type { DomainEvent } from "#core/events/DomainEvent";
import { appContainerOf } from "#src/app";

/** What the worker does: every recorded event to each of its durable handlers, until none is left. */
export async function runDurableHandlers(app: FastifyInstance, db: AppDatabase): Promise<void> {
  const bus = appContainerOf(app).ports.eventBus;

  for (;;) {
    const rows = await db.select().from(eventOutbox);

    if (rows.length === 0) return;
    await db.delete(eventOutbox);
    for (const row of rows) {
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
}
