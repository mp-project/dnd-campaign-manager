import type { RequestContext } from "#core/http/requestContext";
import type { ResponseCampaignImportTemplateDto } from "#src/modules/import-export/domain/dto/ResponseCampaignImportDto";
import type { CampaignImportsService } from "#src/modules/import-export/service/CampaignImportsService";

/** The template of a kind: the import format with one example entry to fill in. */
export class GetCampaignImportTemplateUseCase {
  constructor(private readonly service: CampaignImportsService) {}

  async execute(_context: RequestContext, input: { contentType: string }): Promise<ResponseCampaignImportTemplateDto> {
    return this.service.template(input.contentType) as ResponseCampaignImportTemplateDto;
  }
}
