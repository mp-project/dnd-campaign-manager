import { AbstractController } from "#core/http/controller/AbstractController";
import type { RequestContext } from "#core/http/requestContext";
import { RequestContentUpdateParamsSchema } from "#src/modules/import-export/domain/dto/RequestContentUpdateDto";
import type { StartContentUpdateUseCase } from "#src/modules/import-export/useCase/StartContentUpdateUseCase";

export class StartContentUpdateController extends AbstractController {
  constructor(private readonly useCase: StartContentUpdateUseCase) {
    super();
  }

  handle = async (request: { params: unknown; requestContext: RequestContext }) =>
    this.execute(async () => {
      const params = RequestContentUpdateParamsSchema.parse(request.params);

      return this.accepted(await this.useCase.execute(request.requestContext, params));
    });
}
