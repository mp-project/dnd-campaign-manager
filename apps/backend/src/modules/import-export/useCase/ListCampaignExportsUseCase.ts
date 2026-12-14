import type { RequestContext } from "#core/http/requestContext";
import {
  type ResponseCampaignExportListDto,
  toCampaignExportResponse,
} from "#src/modules/import-export/domain/dto/ResponseCampaignExportDto";
import type { CampaignExportsService } from "#src/modules/import-export/service/CampaignExportsService";

/** The exports under way or still downloadable, newest first (the route lets only game masters and editors in). */
export class ListCampaignExportsUseCase {
  constructor(private readonly service: CampaignExportsService) {}

  async execute(_context: RequestContext, input: { campaignId: string }): Promise<ResponseCampaignExportListDto> {
    return { data: (await this.service.list(input.campaignId, new Date())).map(toCampaignExportResponse) };
  }
}
