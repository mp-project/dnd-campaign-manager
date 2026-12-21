import type { RequestContext } from "#core/http/requestContext";
import type { CampaignsModuleDependencies } from "#src/modules/campaigns/index";
import type { ResponseCampaignExportPreviewDto } from "#src/modules/import-export/domain/dto/ResponseCampaignExportDto";
import type { CampaignExportsService } from "#src/modules/import-export/service/CampaignExportsService";

/** What an export by this actor would hold now (their own private notes count, others' don't). */
export class PreviewCampaignExportUseCase {
  constructor(
    private readonly service: CampaignExportsService,
    private readonly campaigns: CampaignsModuleDependencies["service"],
  ) {}

  async execute(context: RequestContext, input: { campaignId: string }): Promise<ResponseCampaignExportPreviewDto> {
    return this.service.preview(input.campaignId, await this.campaigns.requireActorId(context));
  }
}
