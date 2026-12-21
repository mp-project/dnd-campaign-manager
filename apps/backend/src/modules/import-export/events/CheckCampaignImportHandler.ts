import { AbstractEventHandler } from "#core/events/AbstractEventHandler";
import { EventHandler } from "#core/events/EventHandler";
import {
  CAMPAIGN_IMPORT_UPLOADED_EVENT,
  type CampaignImportUploadedEvent,
} from "#src/modules/import-export/events/CampaignImportEvents";
import type { CampaignImportsService } from "#src/modules/import-export/service/CampaignImportsService";

/** Checks an uploaded import in the worker; a repeated job finds it checked and does nothing. */
@EventHandler(CAMPAIGN_IMPORT_UPLOADED_EVENT, { durable: true })
export class CheckCampaignImportHandler extends AbstractEventHandler<CampaignImportUploadedEvent> {
  constructor(private readonly service: CampaignImportsService) {
    super();
  }

  async handle(event: CampaignImportUploadedEvent): Promise<void> {
    await this.service.check(event.payload.importId);
  }
}
