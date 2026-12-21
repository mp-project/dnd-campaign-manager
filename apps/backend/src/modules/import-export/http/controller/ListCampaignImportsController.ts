import { AbstractController } from "#core/http/controller/AbstractController";
import type { RequestContext } from "#core/http/requestContext";
import { RequestCampaignImportsParamsSchema } from "#src/modules/import-export/domain/dto/RequestCampaignImportDto";
import type { ListCampaignImportsUseCase } from "#src/modules/import-export/useCase/ListCampaignImportsUseCase";

export class ListCampaignImportsController extends AbstractController {
  constructor(private readonly useCase: ListCampaignImportsUseCase) {
    super();
  }

  handle = async (request: { params: unknown; requestContext: RequestContext }) =>
    this.execute(async () => {
      const params = RequestCampaignImportsParamsSchema.parse(request.params);

      return this.ok(await this.useCase.execute(request.requestContext, params));
    });
}
