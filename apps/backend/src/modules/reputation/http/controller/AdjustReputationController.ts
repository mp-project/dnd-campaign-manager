import { AbstractController } from "#core/http/controller/AbstractController";
import type { RequestContext } from "#core/http/requestContext";
import { AdjustReputationSchema } from "#src/modules/reputation/domain/dto/AdjustReputationDto";
import { RequestReputationAccountParamsSchema } from "#src/modules/reputation/domain/dto/RequestReputationDto";
import type { AdjustReputationUseCase } from "#src/modules/reputation/useCase/AdjustReputationUseCase";

export class AdjustReputationController extends AbstractController {
  constructor(private readonly useCase: AdjustReputationUseCase) {
    super();
  }

  handle = async (request: { params: unknown; query?: unknown; body?: unknown; requestContext: RequestContext }) =>
    this.execute(async () => {
      const params = RequestReputationAccountParamsSchema.parse(request.params);
      const command = AdjustReputationSchema.parse(request.body);
      return this.ok(await this.useCase.execute(request.requestContext, { ...params, command }));
    });
}
