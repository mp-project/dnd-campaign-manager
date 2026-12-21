import { AbstractController } from "#core/http/controller/AbstractController";
import type { RequestContext } from "#core/http/requestContext";
import { RequestSoundItemParamsSchema } from "#src/modules/audio/domain/dto/RequestAudioDto";
import { AudioLifecycleCommandSchema } from "#src/modules/audio/domain/dto/UpdatePlaylistDto";
import type { DeleteSoundUseCase } from "#src/modules/audio/useCase/DeleteSoundUseCase";

export class DeleteSoundController extends AbstractController {
  constructor(private readonly useCase: DeleteSoundUseCase) {
    super();
  }

  handle = async (request: { params: unknown; query: unknown; requestContext: RequestContext }) =>
    this.execute(async () => {
      const params = RequestSoundItemParamsSchema.parse(request.params);
      const command = AudioLifecycleCommandSchema.parse(request.query);

      return this.ok(await this.useCase.execute(request.requestContext, { ...params, command }));
    });
}
