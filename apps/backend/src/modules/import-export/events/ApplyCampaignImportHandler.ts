import { AbstractEventHandler } from "#core/events/AbstractEventHandler";
import { EventHandler } from "#core/events/EventHandler";
import {
  CAMPAIGN_IMPORT_CONFIRMED_EVENT,
  type CampaignImportConfirmedEvent,
} from "#src/modules/import-export/events/CampaignImportEvents";
import type { CampaignImportsService } from "#src/modules/import-export/service/CampaignImportsService";

/**
 * Writes a confirmed import in the worker. A failure becomes the import's state instead of a
 * retry; a repeated job finds it done or failed and does nothing.
 */
@EventHandler(CAMPAIGN_IMPORT_CONFIRMED_EVENT, { durable: true })
export class ApplyCampaignImportHandler extends AbstractEventHandler<CampaignImportConfirmedEvent> {
  constructor(private readonly service: CampaignImportsService) {
    super();
  }

  async handle(event: CampaignImportConfirmedEvent): Promise<void> {
    await this.service.apply(event.payload.importId);
  }
}
