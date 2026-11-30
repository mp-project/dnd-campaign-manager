import type { RequestContext } from "#core/http/requestContext";
import { AbstractController } from "#core/http/controller/AbstractController";
import { RequestGlobalSearchQuerySchema } from "#src/modules/search/domain/dto/GlobalSearchDto";
import type { GlobalSearchUseCase } from "#src/modules/search/useCase/GlobalSearchUseCase";

export class GlobalSearchController extends AbstractController {
  constructor(private readonly useCase: GlobalSearchUseCase) {
    super();
  }

  handle = async (request: { query: unknown; requestContext: RequestContext }) =>
    this.execute(async () =>
      this.ok(await this.useCase.execute(request.requestContext, RequestGlobalSearchQuerySchema.parse(request.query))),
    );
}
