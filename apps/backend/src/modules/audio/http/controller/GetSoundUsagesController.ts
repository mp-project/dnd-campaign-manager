import { AbstractController } from "#core/http/controller/AbstractController";
import type { RequestContext } from "#core/http/requestContext";
import { RequestSoundItemParamsSchema } from "#src/modules/audio/domain/dto/RequestAudioDto";
import type { GetSoundUsagesUseCase } from "#src/modules/audio/useCase/GetSoundUsagesUseCase";

export class GetSoundUsagesController extends AbstractController {
  constructor(private readonly useCase: GetSoundUsagesUseCase) {
    super();
  }

  handle = async (request: { params: unknown; requestContext: RequestContext }) =>
    this.execute(async () => {
      const params = RequestSoundItemParamsSchema.parse(request.params);

      return this.ok(await this.useCase.execute(request.requestContext, params));
    });
}
