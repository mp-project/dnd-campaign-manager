import { AbstractController } from "#core/http/controller/AbstractController";
import type { RequestContext } from "#core/http/requestContext";
import { RequestPlaylistItemParamsSchema } from "#src/modules/audio/domain/dto/RequestAudioDto";
import { AudioLifecycleCommandSchema } from "#src/modules/audio/domain/dto/UpdatePlaylistDto";
import type { DeletePlaylistUseCase } from "#src/modules/audio/useCase/DeletePlaylistUseCase";

export class DeletePlaylistController extends AbstractController {
  constructor(private readonly useCase: DeletePlaylistUseCase) {
    super();
  }

  handle = async (request: { params: unknown; query: unknown; requestContext: RequestContext }) =>
    this.execute(async () => {
      const params = RequestPlaylistItemParamsSchema.parse(request.params);
      const command = AudioLifecycleCommandSchema.parse(request.query);

      return this.ok(await this.useCase.execute(request.requestContext, { ...params, command }));
    });
}
