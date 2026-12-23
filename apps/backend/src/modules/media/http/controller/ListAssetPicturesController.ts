import type { RequestContext } from "#core/http/requestContext";
import { AbstractController } from "#core/http/controller/AbstractController";
import { ListAssetPicturesSchema } from "#src/modules/media/domain/dto/AssetPicturesDto";
import { RequestMediaParamsSchema } from "#src/modules/media/domain/dto/RequestMediaDto";
import { ListAssetPicturesUseCase } from "#src/modules/media/useCase/ListAssetPicturesUseCase";

export class ListAssetPicturesController extends AbstractController {
  constructor(private readonly useCase: ListAssetPicturesUseCase) {
    super();
  }

  handle = async (request: { params: unknown; body: unknown; requestContext: RequestContext }) =>
    this.execute(async () => {
      const params = RequestMediaParamsSchema.parse(request.params);
      const command = ListAssetPicturesSchema.parse(request.body);

      return this.ok(await this.useCase.execute(request.requestContext, { ...params, command }));
    });
}
