import type { RequestContext } from "#core/http/requestContext";
import type { CampaignsModuleDependencies } from "#src/modules/campaigns/index";
import { type ResponseCampaignImportDto, toCampaignImportResponse } from "#src/modules/import-export/domain/dto/ResponseCampaignImportDto";
import type { CampaignImportsService } from "#src/modules/import-export/service/CampaignImportsService";

/** Joins the parts; the worker checks the file and the answer's preview follows over realtime. */
export class CompleteCampaignImportUploadUseCase {
  constructor(
    private readonly service: CampaignImportsService,
    private readonly campaigns: CampaignsModuleDependencies["service"],
  ) {}

  async execute(context: RequestContext, input: { campaignId: string; importId: string }): Promise<ResponseCampaignImportDto> {
    const actorId = await this.campaigns.requireActorId(context);
    const now = new Date();
    const row = await this.service.require(input.campaignId, input.importId, now);

    return toCampaignImportResponse(await this.service.completeUpload(row, actorId, now));
  }
}
