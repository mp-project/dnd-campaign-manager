import type { RequestContext } from "#core/http/requestContext";
import type { CreateOfficialCampaignDto, OfficialCampaignDto } from "#src/modules/official/domain/dto/OfficialDto";
import type { OfficialService } from "#src/modules/official/service/OfficialService";

/**
 * Creates an official campaign: owned by the system account like a workbench, so every
 * administrator keeps it; it has no players, counts towards no limit, and what it publishes is
 * official. It starts with the ruleset's official package unless asked otherwise.
 */
export class CreateOfficialCampaignUseCase {
  constructor(private readonly official: OfficialService) {}

  async execute(context: RequestContext, input: CreateOfficialCampaignDto): Promise<OfficialCampaignDto> {
    this.official.assertAdministrator(context);

    const ownerUserId = await this.official.users.service.systemAccountId();
    const created = await this.official.campaigns.create.execute(context, {
      name: input.name,
      description: input.description,
      rulesetId: input.rulesetId,
      ownerUserId,
      officialContent: input.officialContent,
      kind: "OFFICIAL",
    });
    const found = (await this.official.officialCampaigns()).find((campaign) => campaign.id === created.id);

    if (!found) throw new Error("A created official campaign is missing");
    return found;
  }
}
