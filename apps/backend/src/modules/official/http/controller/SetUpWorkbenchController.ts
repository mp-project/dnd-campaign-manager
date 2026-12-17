import { AbstractController } from "#core/http/controller/AbstractController";
import type { RequestContext } from "#core/http/requestContext";
import { SetUpWorkbenchSchema } from "#src/modules/official/domain/dto/OfficialDto";
import type { SetUpWorkbenchUseCase } from "#src/modules/official/useCase/SetUpWorkbenchUseCase";

export class SetUpWorkbenchController extends AbstractController {
  constructor(private readonly useCase: SetUpWorkbenchUseCase) {
    super();
  }

  handle = async (request: { requestContext: RequestContext; body: unknown }) =>
    this.execute(async () =>
      this.created(await this.useCase.execute(request.requestContext, SetUpWorkbenchSchema.parse(request.body))),
    );
}
