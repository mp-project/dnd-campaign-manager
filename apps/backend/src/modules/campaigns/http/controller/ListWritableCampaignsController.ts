import { AbstractController } from "#core/http/controller/AbstractController";
import type { RequestContext } from "#core/http/requestContext";
import type { ListWritableCampaignsUseCase } from "#src/modules/campaigns/useCase/ListWritableCampaignsUseCase";

export class ListWritableCampaignsController extends AbstractController {
  constructor(private readonly useCase: ListWritableCampaignsUseCase) {
    super();
  }

  handle = async (request: { requestContext: RequestContext }) =>
    this.execute(async () => this.ok(await this.useCase.execute(request.requestContext)));
}
