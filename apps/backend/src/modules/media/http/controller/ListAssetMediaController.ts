import type { RequestContext } from "#core/http/requestContext";
import { AbstractController } from "#core/http/controller/AbstractController";
import { RequestAssetMediaParamsSchema, RequestAssetMediaQuerySchema } from "#src/modules/media/domain/dto/RequestMediaDto";
import { ListAssetMediaUseCase } from "#src/modules/media/useCase/ListAssetMediaUseCase";

export class ListAssetMediaController extends AbstractController {
  constructor(private readonly useCase: ListAssetMediaUseCase) {
    super();
  }

  handle = async (request: { params: unknown; query: unknown; requestContext: RequestContext }) =>
    this.execute(async () => {
      const params = RequestAssetMediaParamsSchema.parse(request.params);
      const query = RequestAssetMediaQuerySchema.parse(request.query);

      return this.ok(await this.useCase.execute(request.requestContext, { ...params, ...query }));
    });
}
