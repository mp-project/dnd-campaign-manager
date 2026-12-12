import { AbstractController } from "#core/http/controller/AbstractController";
import type { RequestContext } from "#core/http/requestContext";
import { RequestPlaylistItemParamsSchema } from "#src/modules/audio/domain/dto/RequestAudioDto";
import { AudioLifecycleCommandSchema } from "#src/modules/audio/domain/dto/UpdatePlaylistDto";
import type { RestorePlaylistUseCase } from "#src/modules/audio/useCase/RestorePlaylistUseCase";

export class RestorePlaylistController extends AbstractController {
  constructor(private readonly useCase: RestorePlaylistUseCase) {
    super();
  }

  handle = async (request: { params: unknown; body: unknown; requestContext: RequestContext }) =>
    this.execute(async () => {
      const params = RequestPlaylistItemParamsSchema.parse(request.params);
      const command = AudioLifecycleCommandSchema.parse(request.body);

      return this.ok(await this.useCase.execute(request.requestContext, { ...params, command }));
    });
}
