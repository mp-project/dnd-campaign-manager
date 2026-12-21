import { AbstractController } from "#core/http/controller/AbstractController";
import type { RequestContext } from "#core/http/requestContext";
import { RequestSoundItemParamsSchema } from "#src/modules/audio/domain/dto/RequestAudioDto";
import type { GetSoundUseCase } from "#src/modules/audio/useCase/GetSoundUseCase";

export class GetSoundController extends AbstractController {
  constructor(private readonly useCase: GetSoundUseCase) {
    super();
  }

  handle = async (request: { params: unknown; requestContext: RequestContext }) =>
    this.execute(async () => {
      const params = RequestSoundItemParamsSchema.parse(request.params);

      return this.ok(await this.useCase.execute(request.requestContext, params));
    });
}
