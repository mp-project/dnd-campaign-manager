import type { RequestContext } from "#core/http/requestContext";
import { type ResponseCampaignImportDto, toCampaignImportResponse } from "#src/modules/import-export/domain/dto/ResponseCampaignImportDto";
import type { CampaignImportsService } from "#src/modules/import-export/service/CampaignImportsService";

/** One import with its preview or result; while uploading also the parts that arrived. */
export class GetCampaignImportUseCase {
  constructor(private readonly service: CampaignImportsService) {}

  async execute(_context: RequestContext, input: { campaignId: string; importId: string }): Promise<ResponseCampaignImportDto> {
    const row = await this.service.require(input.campaignId, input.importId, new Date());

    return toCampaignImportResponse(row, await this.service.uploadedParts(row));
  }
}
