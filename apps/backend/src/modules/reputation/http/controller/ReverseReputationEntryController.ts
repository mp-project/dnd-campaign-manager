import { AbstractController } from "#core/http/controller/AbstractController";
import type { RequestContext } from "#core/http/requestContext";
import { ReverseReputationEntrySchema } from "#src/modules/reputation/domain/dto/AdjustReputationDto";
import { RequestReputationEntryParamsSchema } from "#src/modules/reputation/domain/dto/RequestReputationDto";
import type { ReverseReputationEntryUseCase } from "#src/modules/reputation/useCase/ReverseReputationEntryUseCase";

export class ReverseReputationEntryController extends AbstractController {
  constructor(private readonly useCase: ReverseReputationEntryUseCase) {
    super();
  }

  handle = async (request: { params: unknown; query?: unknown; body?: unknown; requestContext: RequestContext }) =>
    this.execute(async () => {
      const params = RequestReputationEntryParamsSchema.parse(request.params);
      const command = ReverseReputationEntrySchema.parse(request.body ?? {});
      return this.ok(await this.useCase.execute(request.requestContext, { ...params, command }));
    });
}
