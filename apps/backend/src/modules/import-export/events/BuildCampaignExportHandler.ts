import { AbstractEventHandler } from "#core/events/AbstractEventHandler";
import { EventHandler } from "#core/events/EventHandler";
import {
  CAMPAIGN_EXPORT_REQUESTED_EVENT,
  type CampaignExportRequestedEvent,
} from "#src/modules/import-export/events/CampaignExportRequestedEvent";
import type { CampaignExportsService } from "#src/modules/import-export/service/CampaignExportsService";

/**
 * Builds a requested export in the worker. Repeated jobs are harmless: a finished or failed export
 * isn't built again, and a failure becomes the export's state instead of a retry.
 */
@EventHandler(CAMPAIGN_EXPORT_REQUESTED_EVENT, { durable: true })
export class BuildCampaignExportHandler extends AbstractEventHandler<CampaignExportRequestedEvent> {
  constructor(private readonly service: CampaignExportsService) {
    super();
  }

  async handle(event: CampaignExportRequestedEvent): Promise<void> {
    await this.service.build(event.payload.exportId);
  }
}
