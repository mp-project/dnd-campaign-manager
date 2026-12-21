import { AbstractEventHandler } from "#core/events/AbstractEventHandler";
import { EventHandler } from "#core/events/EventHandler";
import {
  CONTENT_VERSION_RELEASED_EVENT,
  type ContentVersionReleasedEvent,
} from "#src/modules/import-export/events/CampaignImportEvents";
import type { ContentUpdatesService } from "#src/modules/import-export/service/ContentUpdatesService";

/** Offers a new version of a package to the campaigns holding an older one (letter, push, mail). */
@EventHandler(CONTENT_VERSION_RELEASED_EVENT, { durable: true })
export class OfferContentUpdateHandler extends AbstractEventHandler<ContentVersionReleasedEvent> {
  constructor(private readonly service: ContentUpdatesService) {
    super();
  }

  async handle(event: ContentVersionReleasedEvent): Promise<void> {
    await this.service.offer(event);
  }
}
