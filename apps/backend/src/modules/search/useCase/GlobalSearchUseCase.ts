import type { RequestContext } from "#core/http/requestContext";
import { toCampaignListResponse } from "#src/modules/campaigns/domain/dto/ResponseCampaignDto";
import type { CampaignsModuleDependencies } from "#src/modules/campaigns/index";
import type {
  RequestGlobalSearchQueryDto,
  ResponseGlobalSearchDto,
} from "#src/modules/search/domain/dto/GlobalSearchDto";

const CAMPAIGN_LIMIT = 5;
const PEOPLE_LIMIT = 8;

/**
 * The general search: the account's own campaigns that aren't archived (by name or member, saying
 * which) and the people it plays with in them. Only what the account can see on its own pages.
 */
export class GlobalSearchUseCase {
  constructor(private readonly campaigns: CampaignsModuleDependencies) {}

  async execute(context: RequestContext, query: RequestGlobalSearchQueryDto): Promise<ResponseGlobalSearchDto> {
    const { service } = this.campaigns;
    const actorId = await service.requireActorId(context);
    const { items, people, matches } = await service.searchForActor(actorId, query.q, {
      campaigns: CAMPAIGN_LIMIT,
      people: PEOPLE_LIMIT,
    });
    const campaigns = toCampaignListResponse(
      items.map((item) => service.attachEffectivePermissions(context, item)),
      CAMPAIGN_LIMIT,
      items.length,
      matches,
    ).data;

    return { campaigns, people };
  }
}
