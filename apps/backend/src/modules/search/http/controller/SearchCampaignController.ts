import type { RequestContext } from "#core/http/requestContext";
import { AbstractController } from "#core/http/controller/AbstractController";
import {
  RequestSearchParamsSchema,
  RequestSearchQuerySchema,
} from "#src/modules/search/domain/dto/RequestSearchDto";
import type { SearchCampaignUseCase } from "#src/modules/search/useCase/SearchCampaignUseCase";

export class SearchCampaignController extends AbstractController {
  constructor(private readonly useCase: SearchCampaignUseCase) {
    super();
  }

  handle = async (request: { params: unknown; query: unknown; requestContext: RequestContext }) =>
    this.execute(async () => {
      const { campaignId } = RequestSearchParamsSchema.parse(request.params);
      const query = RequestSearchQuerySchema.parse(request.query);
      return this.ok(await this.useCase.execute(request.requestContext, campaignId, query));
    });
}
