import type { ResponseCampaignImportTypesDto } from "#src/modules/import-export/domain/dto/ResponseCampaignImportDto";
import type { CampaignImportsService } from "#src/modules/import-export/service/CampaignImportsService";

/** The kinds of content an import can bring. */
export class ListCampaignImportTypesUseCase {
  constructor(private readonly service: CampaignImportsService) {}

  async execute(): Promise<ResponseCampaignImportTypesDto> {
    return { data: this.service.contentTypes() };
  }
}
