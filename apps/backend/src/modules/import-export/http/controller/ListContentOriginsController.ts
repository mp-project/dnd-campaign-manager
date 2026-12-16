import { AbstractController } from "#core/http/controller/AbstractController";
import type { RequestContext } from "#core/http/requestContext";
import {
  RequestContentOriginsSchema,
  RequestContentUpdatesParamsSchema,
} from "#src/modules/import-export/domain/dto/RequestContentUpdateDto";
import type { ListContentOriginsUseCase } from "#src/modules/import-export/useCase/ListContentOriginsUseCase";

export class ListContentOriginsController extends AbstractController {
  constructor(private readonly useCase: ListContentOriginsUseCase) {
    super();
  }

  handle = async (request: { params: unknown; body: unknown; requestContext: RequestContext }) =>
    this.execute(async () => {
      const params = RequestContentUpdatesParamsSchema.parse(request.params);
      const body = RequestContentOriginsSchema.parse(request.body);

      return this.ok(await this.useCase.execute(request.requestContext, { ...params, ...body }));
    });
}
