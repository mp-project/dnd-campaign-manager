import { AbstractController } from "#core/http/controller/AbstractController";
import type { RequestContext } from "#core/http/requestContext";
import { RequestPlaylistItemParamsSchema } from "#src/modules/audio/domain/dto/RequestAudioDto";
import { UpdatePlaylistSchema } from "#src/modules/audio/domain/dto/UpdatePlaylistDto";
import type { UpdatePlaylistUseCase } from "#src/modules/audio/useCase/UpdatePlaylistUseCase";

export class UpdatePlaylistController extends AbstractController {
  constructor(private readonly useCase: UpdatePlaylistUseCase) {
    super();
  }

  handle = async (request: { params: unknown; body: unknown; requestContext: RequestContext }) =>
    this.execute(async () => {
      const params = RequestPlaylistItemParamsSchema.parse(request.params);
      const command = UpdatePlaylistSchema.parse(request.body);

      return this.ok(await this.useCase.execute(request.requestContext, { ...params, command }));
    });
}
