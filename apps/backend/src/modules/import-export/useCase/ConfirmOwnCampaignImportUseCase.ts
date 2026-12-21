import type { RequestContext } from "#core/http/requestContext";
import type { CampaignsModuleDependencies } from "#src/modules/campaigns/index";
import type { ConfirmOwnCampaignImportDto } from "#src/modules/import-export/domain/dto/RequestCampaignImportDto";
import { type ResponseCampaignImportDto, toCampaignImportResponse } from "#src/modules/import-export/domain/dto/ResponseCampaignImportDto";
import type { CampaignImportsService } from "#src/modules/import-export/service/CampaignImportsService";

/**
 * Creates the campaign with the chosen name and ruleset (within the owner's plan) and hands the
 * import to the worker, which builds it as the account that confirmed it.
 */
export class ConfirmOwnCampaignImportUseCase {
  constructor(
    private readonly service: CampaignImportsService,
    private readonly campaigns: CampaignsModuleDependencies["service"],
  ) {}

  async execute(context: RequestContext, input: { importId: string } & ConfirmOwnCampaignImportDto): Promise<ResponseCampaignImportDto> {
    const actorId = await this.campaigns.requireActorId(context);
    const now = new Date();
    const row = await this.service.requireOwnCampaignImport(actorId, input.importId, now);

    return toCampaignImportResponse(
      await this.service.confirmCampaign(row, { ...context, actorId }, { name: input.name, rulesetId: input.rulesetId }, now),
    );
  }
}
