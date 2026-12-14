import { CHRONICLED_EVENT_NAMES } from "#core/chronicle/events";
import type { ChroniclePayload } from "#core/chronicle/fact";
import type { DomainEvent } from "#core/events/DomainEvent";
import { AbstractEventHandler } from "#core/events/AbstractEventHandler";
import { EventHandler } from "#core/events/EventHandler";
import type { RealtimeBroker } from "#core/realtime/index";
import type { ChronicleService } from "#src/modules/chronicle/service/ChronicleService";

type ChronicledEvent = DomainEvent<string, ChroniclePayload>;

/**
 * Writes the chronicle entry of every event that carries a `chronicle` fact: one per event (its id
 * is the entry's `sourceEventId`, so a repeated job writes nothing twice), in the session of the
 * event's time, and lets the members' chronicle reload.
 */
@EventHandler(...CHRONICLED_EVENT_NAMES, { durable: true })
export class RecordChronicleEntryHandler extends AbstractEventHandler<ChronicledEvent> {
  constructor(
    private readonly service: ChronicleService,
    private readonly realtime: RealtimeBroker,
  ) {
    super();
  }

  async handle(event: ChronicledEvent): Promise<void> {
    const fact = event.payload.chronicle;

    if (!event.campaignId || !fact) return;

    const row = await this.service.record({
      ...fact,
      params: { ...fact.params },
      campaignId: event.campaignId,
      occurredAt: event.occurredAt,
      sourceEventId: event.id,
      actorId: event.actorId,
    });

    if (row) {
      this.realtime.invalidate(
        { kind: "campaignMembers", campaignId: event.campaignId },
        { resource: "chronicle", campaignId: event.campaignId },
      );
    }
  }
}
