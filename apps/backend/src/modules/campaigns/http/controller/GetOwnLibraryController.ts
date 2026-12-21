import { AbstractController } from "#core/http/controller/AbstractController";
import type { RequestContext } from "#core/http/requestContext";
import type { GetOwnLibraryUseCase } from "#src/modules/campaigns/useCase/GetOwnLibraryUseCase";

export class GetOwnLibraryController extends AbstractController {
  constructor(private readonly useCase: GetOwnLibraryUseCase) {
    super();
  }

  handle = async (request: { requestContext: RequestContext }) =>
    this.execute(async () => this.ok(await this.useCase.execute(request.requestContext)));
}
