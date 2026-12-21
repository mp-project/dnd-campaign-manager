import { AbstractController } from "#core/http/controller/AbstractController";
import type { RequestContext } from "#core/http/requestContext";
import { RequestPlaylistItemParamsSchema } from "#src/modules/audio/domain/dto/RequestAudioDto";
import type { GetPlaylistUseCase } from "#src/modules/audio/useCase/GetPlaylistUseCase";

export class GetPlaylistController extends AbstractController {
  constructor(private readonly useCase: GetPlaylistUseCase) {
    super();
  }

  handle = async (request: { params: unknown; requestContext: RequestContext }) =>
    this.execute(async () => {
      const params = RequestPlaylistItemParamsSchema.parse(request.params);

      return this.ok(await this.useCase.execute(request.requestContext, params));
    });
}
