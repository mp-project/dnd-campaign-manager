import { AbstractController } from "#core/http/controller/AbstractController";
import type { RequestContext } from "#core/http/requestContext";
import {
  RequestReputationAccountsQuerySchema,
  RequestReputationParamsSchema,
} from "#src/modules/reputation/domain/dto/RequestReputationDto";
import type { ListReputationAccountsUseCase } from "#src/modules/reputation/useCase/ListReputationAccountsUseCase";

export class ListReputationAccountsController extends AbstractController {
  constructor(private readonly useCase: ListReputationAccountsUseCase) {
    super();
  }

  handle = async (request: { params: unknown; query?: unknown; body?: unknown; requestContext: RequestContext }) =>
    this.execute(async () => {
      const params = RequestReputationParamsSchema.parse(request.params);
      const query = RequestReputationAccountsQuerySchema.parse(request.query);
      return this.ok(await this.useCase.execute(request.requestContext, { ...params, query }));
    });
}
