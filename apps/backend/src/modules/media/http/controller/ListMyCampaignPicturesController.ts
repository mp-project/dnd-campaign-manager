import { AbstractController } from "#core/http/controller/AbstractController";
import type { RequestContext } from "#core/http/requestContext";
import type { ListMyCampaignPicturesUseCase } from "#src/modules/media/useCase/ListMyCampaignPicturesUseCase";

export class ListMyCampaignPicturesController extends AbstractController {
  constructor(private readonly useCase: ListMyCampaignPicturesUseCase) {
    super();
  }

  handle = async (request: { requestContext: RequestContext }) =>
    this.execute(async () => this.ok(await this.useCase.execute(request.requestContext)));
}
