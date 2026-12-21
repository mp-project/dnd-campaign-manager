import type { RequestContext } from "#core/http/requestContext";
import type { CampaignImportsService } from "#src/modules/import-export/service/CampaignImportsService";

/** Drops an import and its file (not while the worker is at it). */
export class DeleteCampaignImportUseCase {
  constructor(private readonly service: CampaignImportsService) {}

  async execute(_context: RequestContext, input: { campaignId: string; importId: string }): Promise<void> {
    await this.service.remove(await this.service.require(input.campaignId, input.importId, new Date()));
  }
}
