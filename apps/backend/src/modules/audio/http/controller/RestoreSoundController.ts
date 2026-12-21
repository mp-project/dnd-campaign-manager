import { AbstractController } from "#core/http/controller/AbstractController";
import type { RequestContext } from "#core/http/requestContext";
import { RequestSoundItemParamsSchema } from "#src/modules/audio/domain/dto/RequestAudioDto";
import { AudioLifecycleCommandSchema } from "#src/modules/audio/domain/dto/UpdatePlaylistDto";
import type { RestoreSoundUseCase } from "#src/modules/audio/useCase/RestoreSoundUseCase";

export class RestoreSoundController extends AbstractController {
  constructor(private readonly useCase: RestoreSoundUseCase) {
    super();
  }

  handle = async (request: { params: unknown; body: unknown; requestContext: RequestContext }) =>
    this.execute(async () => {
      const params = RequestSoundItemParamsSchema.parse(request.params);
      const command = AudioLifecycleCommandSchema.parse(request.body);

      return this.ok(await this.useCase.execute(request.requestContext, { ...params, command }));
    });
}
