import { AbstractController } from "#core/http/controller/AbstractController";
import type { RequestContext } from "#core/http/requestContext";
import { RequestCampaignClassParamsSchema } from "#src/modules/classes/domain/dto/RequestClassDto";
import type { GetClassUseCase } from "#src/modules/classes/useCase/GetClassUseCase";

export class GetClassController extends AbstractController {
  constructor(private readonly useCase: GetClassUseCase) {
    super();
  }

  handle = async (request: { params: unknown; requestContext: RequestContext }) =>
    this.execute(async () =>
      this.ok(await this.useCase.execute(request.requestContext, RequestCampaignClassParamsSchema.parse(request.params))),
    );
}
