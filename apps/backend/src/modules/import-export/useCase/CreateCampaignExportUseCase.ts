import type { RequestContext } from "#core/http/requestContext";
import type { CampaignsModuleDependencies } from "#src/modules/campaigns/index";
import type { CreateCampaignExportDto } from "#src/modules/import-export/domain/dto/CreateCampaignExportDto";
import {
  type ResponseCampaignExportDto,
  toCampaignExportResponse,
} from "#src/modules/import-export/domain/dto/ResponseCampaignExportDto";
import type { CampaignExportsService } from "#src/modules/import-export/service/CampaignExportsService";

/** Asks for an export; the worker builds it and the answer's progress follows over realtime. */
export class CreateCampaignExportUseCase {
  constructor(
    private readonly service: CampaignExportsService,
    private readonly campaigns: CampaignsModuleDependencies["service"],
  ) {}

  async execute(
    context: RequestContext,
    input: { campaignId: string } & CreateCampaignExportDto,
  ): Promise<ResponseCampaignExportDto> {
    const actorId = await this.campaigns.requireActorId(context);
    const row = await this.service.request({
      campaignId: input.campaignId,
      actorId,
      includeMedia: input.includeMedia,
      now: new Date(),
    });

    return toCampaignExportResponse(row);
  }
}
