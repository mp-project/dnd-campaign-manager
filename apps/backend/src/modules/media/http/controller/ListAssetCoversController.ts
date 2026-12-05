import type { RequestContext } from "#core/http/requestContext";
import { AbstractController } from "#core/http/controller/AbstractController";
import { ListAssetCoversSchema } from "#src/modules/media/domain/dto/AssetCoversDto";
import { RequestMediaParamsSchema } from "#src/modules/media/domain/dto/RequestMediaDto";
import { ListAssetCoversUseCase } from "#src/modules/media/useCase/ListAssetCoversUseCase";

export class ListAssetCoversController extends AbstractController {
  constructor(private readonly useCase: ListAssetCoversUseCase) {
    super();
  }

  handle = async (request: { params: unknown; body: unknown; requestContext: RequestContext }) =>
    this.execute(async () => {
      const params = RequestMediaParamsSchema.parse(request.params);
      const command = ListAssetCoversSchema.parse(request.body);

      return this.ok(await this.useCase.execute(request.requestContext, { ...params, command }));
    });
}
