import type { RequestContext } from "#core/http/requestContext";
import type { CampaignsModuleDependencies } from "#src/modules/campaigns/index";
import { type ResponseCampaignImportListDto, toCampaignImportResponse } from "#src/modules/import-export/domain/dto/ResponseCampaignImportDto";
import type { CampaignImportsService } from "#src/modules/import-export/service/CampaignImportsService";

/** The account's imports of whole campaigns still kept, newest first (the dashboard shows them). */
export class ListOwnCampaignImportsUseCase {
  constructor(
    private readonly service: CampaignImportsService,
    private readonly campaigns: CampaignsModuleDependencies["service"],
  ) {}

  async execute(context: RequestContext): Promise<ResponseCampaignImportListDto> {
    const actorId = await this.campaigns.requireActorId(context);
    const now = new Date();
    const rows = await this.service.listOwnCampaignImports(actorId);

    return { data: rows.filter((row) => row.expiresAt > now).map((row) => toCampaignImportResponse(row)) };
  }
}
