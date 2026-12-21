import { AbstractController } from "#core/http/controller/AbstractController";
import type { RequestContext } from "#core/http/requestContext";
import { RequestSoundItemParamsSchema } from "#src/modules/audio/domain/dto/RequestAudioDto";
import { UpdateSoundSchema } from "#src/modules/audio/domain/dto/UpdateSoundDto";
import type { UpdateSoundUseCase } from "#src/modules/audio/useCase/UpdateSoundUseCase";

export class UpdateSoundController extends AbstractController {
  constructor(private readonly useCase: UpdateSoundUseCase) {
    super();
  }

  handle = async (request: { params: unknown; body: unknown; requestContext: RequestContext }) =>
    this.execute(async () => {
      const params = RequestSoundItemParamsSchema.parse(request.params);
      const command = UpdateSoundSchema.parse(request.body);

      return this.ok(await this.useCase.execute(request.requestContext, { ...params, command }));
    });
}
