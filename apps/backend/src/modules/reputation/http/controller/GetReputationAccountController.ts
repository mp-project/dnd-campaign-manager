import { AbstractController } from "#core/http/controller/AbstractController";
import type { RequestContext } from "#core/http/requestContext";
import { RequestReputationAccountParamsSchema } from "#src/modules/reputation/domain/dto/RequestReputationDto";
import type { GetReputationAccountUseCase } from "#src/modules/reputation/useCase/GetReputationAccountUseCase";

export class GetReputationAccountController extends AbstractController {
  constructor(private readonly useCase: GetReputationAccountUseCase) {
    super();
  }

  handle = async (request: { params: unknown; query?: unknown; body?: unknown; requestContext: RequestContext }) =>
    this.execute(async () => {
      const params = RequestReputationAccountParamsSchema.parse(request.params);
      return this.ok(await this.useCase.execute(request.requestContext, params));
    });
}
