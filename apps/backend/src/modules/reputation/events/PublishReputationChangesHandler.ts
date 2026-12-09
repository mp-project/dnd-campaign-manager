import { AbstractEventHandler } from "#core/events/AbstractEventHandler";
import { EventHandler } from "#core/events/EventHandler";
import { historyChangedEventName, type HistoryChangedEvent } from "#core/history/events";
import type { RealtimeBroker } from "#core/realtime/index";
import { ASSET_ENTITY_TYPE } from "#src/modules/assets/index";
import {
  REPUTATION_ACCOUNT_ENTITY_TYPE,
  REPUTATION_ENTRY_ENTITY_TYPE,
} from "#src/modules/reputation/history/TrackedReputation";
import { REPUTATION_SUBJECT_TYPES } from "#src/modules/reputation/domain/ReputationTiers";

const SUBJECT_TYPES = new Set<string>(REPUTATION_SUBJECT_TYPES);

/**
 * An account was opened or changed, or a subject's name or status did: GMs and editors reload the
 * reputation (players never read it).
 */
@EventHandler(
  historyChangedEventName(REPUTATION_ACCOUNT_ENTITY_TYPE),
  historyChangedEventName(REPUTATION_ENTRY_ENTITY_TYPE),
  historyChangedEventName(ASSET_ENTITY_TYPE),
)
export class PublishReputationChangesHandler extends AbstractEventHandler<HistoryChangedEvent> {
  constructor(private readonly realtime: RealtimeBroker) {
    super();
  }

  async handle(event: HistoryChangedEvent): Promise<void> {
    const { campaignId, entityType, kind } = event.payload;

    if (!campaignId) return;
    if (entityType === ASSET_ENTITY_TYPE && !SUBJECT_TYPES.has(kind ?? "")) return;

    this.realtime.invalidate({ kind: "campaignEditors", campaignId }, { resource: "reputation", campaignId });
  }
}
