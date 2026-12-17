import { AbstractController } from "#core/http/controller/AbstractController";
import type { RequestContext } from "#core/http/requestContext";
import type { GetOfficialLibraryUseCase } from "#src/modules/official/useCase/GetOfficialLibraryUseCase";

export class GetOfficialLibraryController extends AbstractController {
  constructor(private readonly useCase: GetOfficialLibraryUseCase) {
    super();
  }

  handle = async (request: { requestContext: RequestContext }) =>
    this.execute(async () => this.ok(await this.useCase.execute(request.requestContext)));
}
