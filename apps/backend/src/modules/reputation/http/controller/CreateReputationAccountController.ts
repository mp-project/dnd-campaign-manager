import { AbstractController } from "#core/http/controller/AbstractController";
import type { RequestContext } from "#core/http/requestContext";
import { CreateReputationAccountSchema } from "#src/modules/reputation/domain/dto/CreateReputationAccountDto";
import { RequestReputationParamsSchema } from "#src/modules/reputation/domain/dto/RequestReputationDto";
import type { CreateReputationAccountUseCase } from "#src/modules/reputation/useCase/CreateReputationAccountUseCase";

export class CreateReputationAccountController extends AbstractController {
  constructor(private readonly useCase: CreateReputationAccountUseCase) {
    super();
  }

  handle = async (request: { params: unknown; query?: unknown; body?: unknown; requestContext: RequestContext }) =>
    this.execute(async () => {
      const params = RequestReputationParamsSchema.parse(request.params);
      const command = CreateReputationAccountSchema.parse(request.body);
      return this.created(await this.useCase.execute(request.requestContext, { ...params, command }));
    });
}
