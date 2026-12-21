import { AbstractEventHandler } from "#core/events/AbstractEventHandler";
import { EventHandler } from "#core/events/EventHandler";
import {
  MARKETPLACE_VERSION_SUBMITTED_EVENT,
  type MarketplaceVersionSubmittedEvent,
} from "#src/modules/marketplace/events/MarketplaceEvents";
import type { MarketplaceService } from "#src/modules/marketplace/service/MarketplaceService";

/** Builds a submitted version's file in the worker; a repeated job finds it built and does nothing. */
@EventHandler(MARKETPLACE_VERSION_SUBMITTED_EVENT, { durable: true })
export class BuildPackageVersionHandler extends AbstractEventHandler<MarketplaceVersionSubmittedEvent> {
  constructor(private readonly service: MarketplaceService) {
    super();
  }

  async handle(event: MarketplaceVersionSubmittedEvent): Promise<void> {
    await this.service.build(event.payload.versionId);
  }
}
