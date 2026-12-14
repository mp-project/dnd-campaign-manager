import type { RequestContext } from "#core/http/requestContext";
import {
  type ResponseCampaignExportDto,
  toCampaignExportResponse,
} from "#src/modules/import-export/domain/dto/ResponseCampaignExportDto";
import type { CampaignExportsService } from "#src/modules/import-export/service/CampaignExportsService";

/** One export and how far it got; an expired one is gone (404). */
export class GetCampaignExportUseCase {
  constructor(private readonly service: CampaignExportsService) {}

  async execute(_context: RequestContext, input: { campaignId: string; exportId: string }): Promise<ResponseCampaignExportDto> {
    return toCampaignExportResponse(await this.service.require(input.campaignId, input.exportId, new Date()));
  }
}
