import type { RequestContext } from "#core/http/requestContext";
import type { CampaignsModuleDependencies } from "#src/modules/campaigns/index";
import type { CreateOwnCampaignImportDto } from "#src/modules/import-export/domain/dto/RequestCampaignImportDto";
import { type ResponseCampaignImportDto, toCampaignImportResponse } from "#src/modules/import-export/domain/dto/ResponseCampaignImportDto";
import type { CampaignImportsService } from "#src/modules/import-export/service/CampaignImportsService";
import { CAMPAIGN_IMPORT_TYPE } from "#src/modules/import-export/domain/entities/CampaignImportsTable";

/** Announces the ZIP of an export to build a new campaign from; one such import per account at a time. */
export class CreateOwnCampaignImportUseCase {
  constructor(
    private readonly service: CampaignImportsService,
    private readonly campaigns: CampaignsModuleDependencies["service"],
  ) {}

  async execute(context: RequestContext, input: CreateOwnCampaignImportDto): Promise<ResponseCampaignImportDto> {
    const actorId = await this.campaigns.requireActorId(context);
    const row = await this.service.create({ ...input, campaignId: null, contentType: CAMPAIGN_IMPORT_TYPE, actorId, now: new Date() });

    return toCampaignImportResponse(row, []);
  }
}
