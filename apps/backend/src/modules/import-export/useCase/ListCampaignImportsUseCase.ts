import type { RequestContext } from "#core/http/requestContext";
import { type ResponseCampaignImportListDto, toCampaignImportResponse } from "#src/modules/import-export/domain/dto/ResponseCampaignImportDto";
import type { CampaignImportsService } from "#src/modules/import-export/service/CampaignImportsService";

/** The campaign's imports still kept, newest first. */
export class ListCampaignImportsUseCase {
  constructor(private readonly service: CampaignImportsService) {}

  async execute(_context: RequestContext, input: { campaignId: string }): Promise<ResponseCampaignImportListDto> {
    const rows = await this.service.list(input.campaignId);

    return { data: rows.map((row) => toCampaignImportResponse(row)) };
  }
}
