import type { RequestContext } from "#core/http/requestContext";
import type { ResponseCampaignExportLinkDto } from "#src/modules/import-export/domain/dto/ResponseCampaignExportDto";
import type { CampaignExportsService } from "#src/modules/import-export/service/CampaignExportsService";

/** Where a finished export's file is fetched: a signed link, or null (then through `…/file`). */
export class GetCampaignExportLinkUseCase {
  constructor(private readonly service: CampaignExportsService) {}

  execute(_context: RequestContext, input: { campaignId: string; exportId: string }): Promise<ResponseCampaignExportLinkDto> {
    return this.service.link(input.campaignId, input.exportId, new Date());
  }
}
