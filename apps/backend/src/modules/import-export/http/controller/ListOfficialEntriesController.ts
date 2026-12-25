import { AbstractController } from "#core/http/controller/AbstractController";
import type { RequestContext } from "#core/http/requestContext";
import { RequestContentUpdatesParamsSchema, RequestOfficialEntriesQuerySchema } from "#src/modules/import-export/domain/dto/RequestContentUpdateDto";
import type { ListOfficialEntriesUseCase } from "#src/modules/import-export/useCase/ListOfficialEntriesUseCase";

export class ListOfficialEntriesController extends AbstractController {
  constructor(private readonly useCase: ListOfficialEntriesUseCase) {
    super();
  }

  handle = async (request: { params: unknown; query: unknown; requestContext: RequestContext }) =>
    this.execute(async () => {
      const params = RequestContentUpdatesParamsSchema.parse(request.params);
      const { kind } = RequestOfficialEntriesQuerySchema.parse(request.query);

      return this.ok(await this.useCase.execute(request.requestContext, { ...params, kind }));
    });
}
