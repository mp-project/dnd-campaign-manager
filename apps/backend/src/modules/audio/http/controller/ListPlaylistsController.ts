import { AbstractController } from "#core/http/controller/AbstractController";
import type { RequestContext } from "#core/http/requestContext";
import { RequestAudioParamsSchema, RequestPlaylistsQuerySchema } from "#src/modules/audio/domain/dto/RequestAudioDto";
import type { ListPlaylistsUseCase } from "#src/modules/audio/useCase/ListPlaylistsUseCase";

export class ListPlaylistsController extends AbstractController {
  constructor(private readonly useCase: ListPlaylistsUseCase) {
    super();
  }

  handle = async (request: { params: unknown; query: unknown; requestContext: RequestContext }) =>
    this.execute(async () => {
      const { campaignId } = RequestAudioParamsSchema.parse(request.params);
      const query = RequestPlaylistsQuerySchema.parse(request.query);

      return this.ok(await this.useCase.execute(request.requestContext, { campaignId, query }));
    });
}
