import { AbstractController } from "#core/http/controller/AbstractController";
import type { RequestContext } from "#core/http/requestContext";
import type { OpenLibraryUseCase } from "#src/modules/campaigns/useCase/OpenLibraryUseCase";

export class OpenLibraryController extends AbstractController {
  constructor(private readonly useCase: OpenLibraryUseCase) {
    super();
  }

  handle = async (request: { requestContext: RequestContext }) =>
    this.execute(async () => {
      const { library, created } = await this.useCase.execute(request.requestContext);
      return created ? this.created(library) : this.ok(library);
    });
}
