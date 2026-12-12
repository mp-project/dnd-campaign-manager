import { AbstractController } from "#core/http/controller/AbstractController";
import type { RequestContext } from "#core/http/requestContext";
import { CreatePlaylistSchema } from "#src/modules/audio/domain/dto/CreatePlaylistDto";
import { RequestAudioParamsSchema } from "#src/modules/audio/domain/dto/RequestAudioDto";
import type { CreatePlaylistUseCase } from "#src/modules/audio/useCase/CreatePlaylistUseCase";

export class CreatePlaylistController extends AbstractController {
  constructor(private readonly useCase: CreatePlaylistUseCase) {
    super();
  }

  handle = async (request: { params: unknown; body: unknown; requestContext: RequestContext }) =>
    this.execute(async () => {
      const { campaignId } = RequestAudioParamsSchema.parse(request.params);
      const command = CreatePlaylistSchema.parse(request.body);

      return this.created(await this.useCase.execute(request.requestContext, { campaignId, command }));
    });
}
