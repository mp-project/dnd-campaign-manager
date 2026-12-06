import { AbstractEventHandler } from "#core/events/AbstractEventHandler";
import { EventHandler } from "#core/events/EventHandler";
import { historyChangedEventName, type HistoryChangedEvent } from "#core/history/events";
import type { RealtimeBroker } from "#core/realtime/index";
import { ASSET_ENTITY_TYPE } from "#src/modules/assets/index";
import {
  SPECIES_ENTITY_TYPE,
  SPECIES_VARIANT_ENTITY_TYPE,
} from "#src/modules/species/history/TrackedSpecies";

/**
 * A species or variant of a campaign changed (definition, release, status …): every member reloads
 * the species they read. The message names nothing, because what a player sees depends on
 * releases; the API decides on reload. Global rule content has no campaign and sends nothing.
 */
@EventHandler(
  historyChangedEventName(SPECIES_ENTITY_TYPE),
  historyChangedEventName(SPECIES_VARIANT_ENTITY_TYPE),
  historyChangedEventName(ASSET_ENTITY_TYPE),
)
export class PublishSpeciesChangesHandler extends AbstractEventHandler<HistoryChangedEvent> {
  constructor(private readonly realtime: RealtimeBroker) {
    super();
  }

  async handle(event: HistoryChangedEvent): Promise<void> {
    const { campaignId, entityType, kind } = event.payload;

    // The asset rows of species and variants, whichever action changed them (also undo, generic routes).
    if (!campaignId || (entityType === ASSET_ENTITY_TYPE && kind !== "SPECIES" && kind !== "SPECIES_VARIANT")) return;

    this.realtime.invalidate({ kind: "campaignMembers", campaignId }, { resource: "species", campaignId });
  }
}
