import type { RequestContext } from "#core/http/requestContext";
import type { CampaignExportsService } from "#src/modules/import-export/service/CampaignExportsService";

/** Deletes a finished or failed export with its file; one under way is 409 `exportRunning`. */
export class DeleteCampaignExportUseCase {
  constructor(private readonly service: CampaignExportsService) {}

  execute(_context: RequestContext, input: { campaignId: string; exportId: string }): Promise<void> {
    return this.service.remove(input.campaignId, input.exportId, new Date());
  }
}
