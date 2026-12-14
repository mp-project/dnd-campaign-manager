import type { RequestContext } from "#core/http/requestContext";
import type { CampaignsModuleDependencies } from "#src/modules/campaigns/index";
import type { ConfirmCampaignImportDto } from "#src/modules/import-export/domain/dto/RequestCampaignImportDto";
import { type ResponseCampaignImportDto, toCampaignImportResponse } from "#src/modules/import-export/domain/dto/ResponseCampaignImportDto";
import type { CampaignImportsService } from "#src/modules/import-export/service/CampaignImportsService";

/**
 * The decision after the check; the worker writes the entries as the person who confirmed it, with
 * that person's rights at the time of writing.
 */
export class ConfirmCampaignImportUseCase {
  constructor(
    private readonly service: CampaignImportsService,
    private readonly campaigns: CampaignsModuleDependencies["service"],
  ) {}

  async execute(
    context: RequestContext,
    input: { campaignId: string; importId: string; options: ConfirmCampaignImportDto },
  ): Promise<ResponseCampaignImportDto> {
    const actorId = await this.campaigns.requireActorId(context);
    const now = new Date();
    const row = await this.service.require(input.campaignId, input.importId, now);

    return toCampaignImportResponse(await this.service.confirm(row, { ...context, actorId }, input.options, now));
  }
}
