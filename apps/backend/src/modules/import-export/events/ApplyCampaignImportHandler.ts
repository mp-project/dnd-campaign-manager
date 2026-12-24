import { AbstractEventHandler } from "#core/events/AbstractEventHandler";
import { EventHandler } from "#core/events/EventHandler";
import {
  CAMPAIGN_IMPORT_CONFIRMED_EVENT,
  CAMPAIGN_IMPORT_RESUMED_EVENT,
  type CampaignImportConfirmedEvent,
  type CampaignImportResumedEvent,
} from "#src/modules/import-export/events/CampaignImportEvents";
import type { CampaignImportsService } from "#src/modules/import-export/service/CampaignImportsService";

/**
 * Writes a confirmed import in the worker, or goes on with one that was cut off. A failure becomes
 * the import's state instead of a retry; a repeated job finds it done or failed and does nothing,
 * and one run again after its worker died goes on from the journal.
 */
@EventHandler(CAMPAIGN_IMPORT_CONFIRMED_EVENT, CAMPAIGN_IMPORT_RESUMED_EVENT, { durable: true })
export class ApplyCampaignImportHandler extends AbstractEventHandler<CampaignImportConfirmedEvent | CampaignImportResumedEvent> {
  constructor(private readonly service: CampaignImportsService) {
    super();
  }

  async handle(event: CampaignImportConfirmedEvent | CampaignImportResumedEvent): Promise<void> {
    await this.service.apply(event.payload.importId);
  }
}
