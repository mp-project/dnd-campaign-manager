import { AbstractController } from "#core/http/controller/AbstractController";
import type { RequestContext } from "#core/http/requestContext";
import type { ListOfficialCampaignsUseCase } from "#src/modules/official/useCase/ListOfficialCampaignsUseCase";

export class ListOfficialCampaignsController extends AbstractController {
  constructor(private readonly useCase: ListOfficialCampaignsUseCase) {
    super();
  }

  handle = async (request: { requestContext: RequestContext }) =>
    this.execute(async () => this.ok(await this.useCase.execute(request.requestContext)));
}
