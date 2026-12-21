import { AbstractController } from "#core/http/controller/AbstractController";
import type { RequestContext } from "#core/http/requestContext";
import { RequestAudioParamsSchema, RequestSoundsQuerySchema } from "#src/modules/audio/domain/dto/RequestAudioDto";
import type { ListSoundsUseCase } from "#src/modules/audio/useCase/ListSoundsUseCase";

export class ListSoundsController extends AbstractController {
  constructor(private readonly useCase: ListSoundsUseCase) {
    super();
  }

  handle = async (request: { params: unknown; query: unknown; requestContext: RequestContext }) =>
    this.execute(async () => {
      const { campaignId } = RequestAudioParamsSchema.parse(request.params);
      const query = RequestSoundsQuerySchema.parse(request.query);

      return this.ok(await this.useCase.execute(request.requestContext, { campaignId, query }));
    });
}
