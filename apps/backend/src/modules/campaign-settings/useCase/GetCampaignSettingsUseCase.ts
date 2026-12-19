import type { RequestContext } from "#core/http/requestContext";
import type { ResponseCampaignSettingsDto } from "#src/modules/campaign-settings/domain/dto/ResponseCampaignSettingsDto";
import type { CampaignSettingsService } from "#src/modules/campaign-settings/service/CampaignSettingsService";

/**
 * The campaign's settings for a member (the route checks the membership). Every section stored so
 * far is meant for all members (table rules); sections only the game master may know come with a
 * player view of their own.
 */
export class GetCampaignSettingsUseCase {
  constructor(private readonly service: CampaignSettingsService) {}

  async execute(_context: RequestContext, campaignId: string): Promise<ResponseCampaignSettingsDto> {
    const { db, repository } = this.service;

    return this.service.respond(campaignId, await repository.findByCampaign(db, campaignId), db);
  }
}
