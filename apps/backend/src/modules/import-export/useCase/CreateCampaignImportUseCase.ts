import type { RequestContext } from "#core/http/requestContext";
import type { CampaignsModuleDependencies } from "#src/modules/campaigns/index";
import type { CreateCampaignImportDto } from "#src/modules/import-export/domain/dto/RequestCampaignImportDto";
import { type ResponseCampaignImportDto, toCampaignImportResponse } from "#src/modules/import-export/domain/dto/ResponseCampaignImportDto";
import type { CampaignImportsService } from "#src/modules/import-export/service/CampaignImportsService";

/** Announces an import's file; the parts follow, then `complete` hands it to the worker's check. */
export class CreateCampaignImportUseCase {
  constructor(
    private readonly service: CampaignImportsService,
    private readonly campaigns: CampaignsModuleDependencies["service"],
  ) {}

  async execute(context: RequestContext, input: { campaignId: string } & CreateCampaignImportDto): Promise<ResponseCampaignImportDto> {
    const actorId = await this.campaigns.requireActorId(context);
    const row = await this.service.create({ ...input, actorId, now: new Date() });

    return toCampaignImportResponse(row, []);
  }
}
