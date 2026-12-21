import { AbstractController } from "#core/http/controller/AbstractController";
import type { RequestContext } from "#core/http/requestContext";
import type { ListMyRecentContentUseCase } from "#src/modules/assets/useCase/ListMyRecentContentUseCase";

export class ListMyRecentContentController extends AbstractController {
  constructor(private readonly useCase: ListMyRecentContentUseCase) {
    super();
  }

  handle = async (request: { requestContext: RequestContext }) =>
    this.execute(async () => this.ok(await this.useCase.execute(request.requestContext)));
}
