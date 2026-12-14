import { AbstractController } from "#core/http/controller/AbstractController";
import type { RequestContext } from "#core/http/requestContext";
import { RequestCampaignExportsParamsSchema } from "#src/modules/import-export/domain/dto/RequestCampaignExportDto";
import type { ListCampaignExportsUseCase } from "#src/modules/import-export/useCase/ListCampaignExportsUseCase";

export class ListCampaignExportsController extends AbstractController {
  constructor(private readonly useCase: ListCampaignExportsUseCase) {
    super();
  }

  handle = async (request: { params: unknown; requestContext: RequestContext }) =>
    this.execute(async () => {
      const params = RequestCampaignExportsParamsSchema.parse(request.params);

      return this.ok(await this.useCase.execute(request.requestContext, params));
    });
}
