import { AbstractController } from "#core/http/controller/AbstractController";
import type { RequestContext } from "#core/http/requestContext";
import type { SetUpOfficialLibraryUseCase } from "#src/modules/official/useCase/SetUpOfficialLibraryUseCase";

export class SetUpOfficialLibraryController extends AbstractController {
  constructor(private readonly useCase: SetUpOfficialLibraryUseCase) {
    super();
  }

  handle = async (request: { requestContext: RequestContext }) =>
    this.execute(async () => {
      const { library, created } = await this.useCase.execute(request.requestContext);
      return created ? this.created({ library }) : this.ok({ library });
    });
}
