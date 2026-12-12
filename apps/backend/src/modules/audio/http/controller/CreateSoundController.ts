import { AbstractController } from "#core/http/controller/AbstractController";
import type { RequestContext } from "#core/http/requestContext";
import { CreateSoundSchema } from "#src/modules/audio/domain/dto/CreateSoundDto";
import { RequestAudioParamsSchema } from "#src/modules/audio/domain/dto/RequestAudioDto";
import type { CreateSoundUseCase } from "#src/modules/audio/useCase/CreateSoundUseCase";

export class CreateSoundController extends AbstractController {
  constructor(private readonly useCase: CreateSoundUseCase) {
    super();
  }

  handle = async (request: { params: unknown; body: unknown; requestContext: RequestContext }) =>
    this.execute(async () => {
      const { campaignId } = RequestAudioParamsSchema.parse(request.params);
      const command = CreateSoundSchema.parse(request.body);

      return this.created(await this.useCase.execute(request.requestContext, { campaignId, command }));
    });
}
