import { AbstractController } from "#core/http/controller/AbstractController";
import type { RequestContext } from "#core/http/requestContext";
import {
  RequestReputationEntriesQuerySchema,
  RequestReputationParamsSchema,
} from "#src/modules/reputation/domain/dto/RequestReputationDto";
import type { ListRecentReputationEntriesUseCase } from "#src/modules/reputation/useCase/ListRecentReputationEntriesUseCase";

export class ListRecentReputationEntriesController extends AbstractController {
  constructor(private readonly useCase: ListRecentReputationEntriesUseCase) {
    super();
  }

  handle = async (request: { params: unknown; query?: unknown; body?: unknown; requestContext: RequestContext }) =>
    this.execute(async () => {
      const params = RequestReputationParamsSchema.parse(request.params);
      const { limit } = RequestReputationEntriesQuerySchema.parse(request.query);
      return this.ok(await this.useCase.execute(request.requestContext, { ...params, limit }));
    });
}
