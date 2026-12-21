import type { RequestContext } from "#core/http/requestContext";
import type { OfficialCampaignDto } from "#src/modules/official/domain/dto/OfficialDto";
import type { OfficialService } from "#src/modules/official/service/OfficialService";

/** The official campaigns, archived ones included, with their ruleset. */
export class ListOfficialCampaignsUseCase {
  constructor(private readonly official: OfficialService) {}

  async execute(context: RequestContext): Promise<{ data: OfficialCampaignDto[] }> {
    this.official.assertAdministrator(context);

    return { data: await this.official.officialCampaigns() };
  }
}
