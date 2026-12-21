import { AbstractController } from "#core/http/controller/AbstractController";
import type { RequestContext } from "#core/http/requestContext";
import type { ListOwnCampaignImportsUseCase } from "#src/modules/import-export/useCase/ListOwnCampaignImportsUseCase";

export class ListOwnCampaignImportsController extends AbstractController {
  constructor(private readonly useCase: ListOwnCampaignImportsUseCase) {
    super();
  }

  handle = async (request: { requestContext: RequestContext }) =>
    this.execute(async () => this.ok(await this.useCase.execute(request.requestContext)));
}
