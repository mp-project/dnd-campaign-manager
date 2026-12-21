import { AbstractController } from "#core/http/controller/AbstractController";
import type { RequestContext } from "#core/http/requestContext";
import type { ListMySessionsUseCase } from "#src/modules/sessions/useCase/ListMySessionsUseCase";

export class ListMySessionsController extends AbstractController {
  constructor(private readonly useCase: ListMySessionsUseCase) {
    super();
  }

  handle = async (request: { requestContext: RequestContext }) =>
    this.execute(async () => this.ok(await this.useCase.execute(request.requestContext)));
}
