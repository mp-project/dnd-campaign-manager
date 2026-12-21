import { AbstractController } from "#core/http/controller/AbstractController";
import type { RequestContext } from "#core/http/requestContext";
import { RequestContentUpdatesParamsSchema, RequestOfficialContentSchema } from "#src/modules/import-export/domain/dto/RequestContentUpdateDto";
import type { StartOfficialContentUseCase } from "#src/modules/import-export/useCase/StartOfficialContentUseCase";

export class StartOfficialContentController extends AbstractController {
  constructor(private readonly useCase: StartOfficialContentUseCase) {
    super();
  }

  handle = async (request: { params: unknown; body: unknown; requestContext: RequestContext }) =>
    this.execute(async () => {
      const params = RequestContentUpdatesParamsSchema.parse(request.params);

      const kind = RequestOfficialContentSchema.parse(request.body)?.kind ?? null;

      return this.accepted(await this.useCase.execute(request.requestContext, { ...params, kind }));
    });
}
